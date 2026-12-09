"""Walk a whole bracket through with an in-memory stand-in for the collection."""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from bson import ObjectId

from app.services import progression
from app.services.formats import double_elimination, groups_knockout, single_elimination


class FakeCursor:
    def __init__(self, items):
        self._items = list(items)

    def __aiter__(self):
        self._iter = iter(self._items)
        return self

    async def __anext__(self):
        try:
            return next(self._iter)
        except StopIteration as exc:
            raise StopAsyncIteration from exc


class FakeMatches:
    """The slice of the motor collection API that progression uses."""

    def __init__(self, documents):
        self.documents = {doc["_id"]: doc for doc in documents}

    async def find_one(self, query):
        return self.documents.get(query["_id"])

    def find(self, query):
        matched = []
        for doc in self.documents.values():
            ok = True
            for key, value in query.items():
                cur = doc
                for part in key.split("."):
                    cur = cur.get(part) if isinstance(cur, dict) else None
                if cur != value:
                    ok = False
                    break
            if ok:
                matched.append(doc)
        return FakeCursor(matched)

    async def update_one(self, query, update):
        document = self.documents[query["_id"]]
        document.update(update["$set"])


def materialise(plans):
    """Give plans real ids and resolve local refs, the way the service does."""
    ids = {plan["ref"]: ObjectId() for plan in plans}
    documents = []
    for plan in plans:
        document = dict(plan)
        document["_id"] = ids[document.pop("ref")]
        document["next_match_id"] = ids.get(document.pop("next_ref", None))
        document["loser_next_match_id"] = ids.get(document.pop("loser_next_ref", None))
        documents.append(document)
    return documents


async def play_bracket(documents):
    """Home side always wins, so the top of every feeder advances."""
    collection = FakeMatches(documents)
    for document in sorted(documents, key=lambda d: (d["round"], d["slot"])):
        if document["status"] == "bye":
            await progression.advance(collection, document)
            continue
        assert document["home"]["participant_id"], f"{document['round_name']} {document['slot']} has no home side"
        assert document["away"]["participant_id"], f"{document['round_name']} {document['slot']} has no away side"
        document["winner_id"] = document["home"]["participant_id"]
        document["loser_id"] = document["away"]["participant_id"]
        document["status"] = "completed"
        await progression.advance(collection, document)
    return documents


def entries(count):
    return [{"pid": f"p{i}", "name": f"Player {i}", "seed": i} for i in range(1, count + 1)]


def test_single_elimination_plays_through_to_a_champion():
    documents = materialise(single_elimination.generate(entries(8), seeding="seeded", third_place_match=True))
    asyncio.run(play_bracket(documents))
    final = next(d for d in documents if d["round_name"] == "Final")
    assert final["winner_id"] == "p1"
    third = next(d for d in documents if d["stage"] == "third_place")
    assert third["home"]["participant_id"] and third["away"]["participant_id"]


def test_single_elimination_with_byes_plays_through():
    documents = materialise(single_elimination.generate(entries(11), seeding="seeded"))
    asyncio.run(play_bracket(documents))
    assert next(d for d in documents if d["round_name"] == "Final")["winner_id"] == "p1"


def test_double_elimination_fills_the_grand_final():
    documents = materialise(double_elimination.generate(entries(8), seeding="seeded"))
    asyncio.run(play_bracket(documents))
    grand = next(d for d in documents if d["stage"] == "grand_final")
    assert grand["winner_id"] == "p1"
    assert all(d["status"] in {"completed", "bye"} for d in documents)


def test_double_elimination_with_byes_and_small_fields():
    for count in (2, 3, 5, 6, 7):
        documents = materialise(double_elimination.generate(entries(count), seeding="seeded"))
        asyncio.run(play_bracket(documents))
        grand = next(d for d in documents if d["stage"] == "grand_final")
        assert grand["winner_id"] == "p1"
        assert all(d["status"] in {"completed", "bye"} for d in documents)


def test_groups_knockout_with_six_qualifiers_promotes_past_byes():
    participants = entries(9)
    tid = ObjectId()
    plans = groups_knockout.generate(participants, groups_count=3, advance_per_group=2, seeding="seeded")
    documents = materialise(plans)
    for doc in documents:
        doc["tournament_id"] = tid

    collection = FakeMatches(documents)
    # Play group matches first
    async def run():
        for doc in sorted([d for d in documents if d["stage"] == "group"], key=lambda d: (d["round"], d["slot"])):
            doc["winner_id"] = doc["home"]["participant_id"]
            doc["loser_id"] = doc["away"]["participant_id"]
            doc["status"] = "completed"
        mapping = {
            f"Group {g} #{pos}": participants[(ord(g) - ord("A")) * 3 + pos - 1]
            for g in ("A", "B", "C")
            for pos in (1, 2)
        }
        await progression.seat_participants(collection, tid, mapping)
        for doc in sorted([d for d in documents if d["stage"] == "main"], key=lambda d: (d["round"], d["slot"])):
            if doc["status"] == "bye":
                continue
            assert doc["home"]["participant_id"] and doc["away"]["participant_id"]
            doc["winner_id"] = doc["home"]["participant_id"]
            doc["loser_id"] = doc["away"]["participant_id"]
            doc["status"] = "completed"
            await progression.advance(collection, doc)

    asyncio.run(run())
    final = next(d for d in documents if d["stage"] == "main" and d["round_name"] == "Final")
    assert final["winner_id"] is not None


def test_ensure_reopenable_blocks_when_downstream_decided():
    documents = materialise(single_elimination.generate(entries(4), seeding="seeded"))
    asyncio.run(play_bracket(documents))
    sf1 = next(d for d in documents if d["round"] == 1 and d["slot"] == 1)
    collection = FakeMatches(documents)
    try:
        asyncio.run(progression.ensure_reopenable(collection, sf1, {"winner_id": "p4", "loser_id": "p1"}))
    except progression.ProgressionConflictError:
        pass
    else:
        raise AssertionError("expected ProgressionConflictError when downstream final is decided")
