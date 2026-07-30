"""Walk a whole bracket through with an in-memory stand-in for the collection."""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from bson import ObjectId

from app.services import progression
from app.services.formats import double_elimination, single_elimination


class FakeMatches:
    """The slice of the motor collection API that progression.advance uses."""

    def __init__(self, documents):
        self.documents = {doc["_id"]: doc for doc in documents}

    async def find_one(self, query):
        return self.documents.get(query["_id"])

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
