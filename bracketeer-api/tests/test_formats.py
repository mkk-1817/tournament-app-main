"""Fixture generators and standings, no database required."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services.formats import double_elimination, groups_knockout, round_robin, single_elimination, swiss
from app.services.scoring import resolve_result
from app.services.standings import compute


def entries(count: int):
    return [{"pid": f"p{i}", "name": f"Player {i}", "seed": i} for i in range(1, count + 1)]


def test_round_robin_every_pair_meets_once():
    plans = round_robin.generate(entries(6))
    assert len(plans) == 15
    pairs = {
        frozenset({p["home"]["participant_id"], p["away"]["participant_id"]}) for p in plans
    }
    assert len(pairs) == 15
    assert max(p["round"] for p in plans) == 5


def test_round_robin_handles_odd_field_with_byes():
    plans = round_robin.generate(entries(5))
    assert len(plans) == 10
    per_round = {}
    for plan in plans:
        per_round.setdefault(plan["round"], []).append(plan)
    assert all(len(matches) == 2 for matches in per_round.values())


def test_round_robin_two_legs_reverses_fixtures():
    plans = round_robin.generate(entries(4), legs=2)
    assert len(plans) == 12
    first_leg = {(p["home"]["participant_id"], p["away"]["participant_id"]) for p in plans if p["round"] <= 3}
    second_leg = {(p["home"]["participant_id"], p["away"]["participant_id"]) for p in plans if p["round"] > 3}
    assert first_leg == {(a, h) for h, a in second_leg}


def test_single_elimination_seeds_top_against_bottom():
    plans = single_elimination.generate(entries(8), seeding="seeded")
    assert len(plans) == 7
    opener = next(p for p in plans if p["round"] == 1 and p["slot"] == 1)
    assert {opener["home"]["seed"], opener["away"]["seed"]} == {1, 8}
    assert next(p for p in plans if p["round"] == 3)["round_name"] == "Final"


def test_single_elimination_gives_byes_to_top_seeds():
    plans = single_elimination.generate(entries(6), seeding="seeded")
    byes = [p for p in plans if p["status"] == "bye"]
    assert len(byes) == 2
    advanced = {p["winner_id"] for p in byes}
    assert advanced == {"p1", "p2"}
    semi = next(p for p in plans if p["round"] == 2 and p["slot"] == 1)
    assert semi["home"]["participant_id"] == "p1"


def test_single_elimination_third_place_takes_semi_final_losers():
    plans = single_elimination.generate(entries(4), third_place_match=True)
    third = next(p for p in plans if p["stage"] == "third_place")
    feeders = [p for p in plans if p["loser_next_ref"] == third["ref"]]
    assert len(feeders) == 2


def test_double_elimination_structure():
    plans = double_elimination.generate(entries(8))
    winners = [p for p in plans if p["stage"] == "main"]
    losers = [p for p in plans if p["stage"] == "losers"]
    finals = [p for p in plans if p["stage"] == "grand_final"]
    assert len(winners) == 7
    assert len(losers) == 6            # 2 + 2 + 1 + 1
    assert len(finals) == 1
    # every winners-bracket match sends its loser somewhere
    assert all(p["loser_next_ref"] for p in winners)


def test_double_elimination_small_field():
    plans = double_elimination.generate(entries(4))
    assert len([p for p in plans if p["stage"] == "losers"]) == 2
    assert len([p for p in plans if p["stage"] == "grand_final"]) == 1


def test_swiss_first_round_pairs_everyone_once():
    plans = swiss.generate(entries(8))
    assert len(plans) == 4
    seated = [p["home"]["participant_id"] for p in plans] + [p["away"]["participant_id"] for p in plans]
    assert len(set(seated)) == 8


def test_swiss_odd_field_awards_one_bye():
    plans = swiss.generate_round(entries(7), round_no=1)
    byes = [p for p in plans if p["status"] == "bye"]
    assert len(byes) == 1
    assert byes[0]["winner_id"] is not None


def test_swiss_avoids_rematches():
    field = entries(4)
    first = swiss.generate_round(field, round_no=1)
    played = {
        tuple(sorted((p["home"]["participant_id"], p["away"]["participant_id"]))) for p in first
    }
    second = swiss.generate_round(field, round_no=2, played=played, ranked=[p["pid"] for p in field])
    repeats = {
        tuple(sorted((p["home"]["participant_id"], p["away"]["participant_id"]))) for p in second
    } & played
    assert repeats == set()


def test_groups_knockout_splits_and_links():
    plans = groups_knockout.generate(entries(8), groups_count=2, advance_per_group=2)
    group_matches = [p for p in plans if p["stage"] == "group"]
    knockout = [p for p in plans if p["stage"] == "main"]
    assert len(group_matches) == 12          # two groups of four, six matches each
    assert len(knockout) == 3                # two semi-finals and a final
    semis = [p for p in knockout if p["round_name"] == "Semi-final"]
    sources = {semis[0]["home"]["source"], semis[0]["away"]["source"]}
    assert sources == {"Group A #1", "Group B #2"}


def test_groups_knockout_starts_after_the_group_rounds():
    plans = groups_knockout.generate(entries(8), groups_count=2, advance_per_group=2)
    last_group_round = max(p["round"] for p in plans if p["stage"] == "group")
    first_knockout_round = min(p["round"] for p in plans if p["stage"] == "main")
    assert first_knockout_round == last_group_round + 1


def test_scoring_reads_sets_for_set_based_sports():
    profile = {"mode": "sets", "allow_draw": False}
    result = resolve_result(
        {"sets": [{"home": 21, "away": 15}, {"home": 19, "away": 21}, {"home": 21, "away": 17}]},
        "p1", "p2", profile,
    )
    assert result["home_score"] == 2 and result["away_score"] == 1
    assert result["winner_id"] == "p1" and result["loser_id"] == "p2"


def test_scoring_rejects_a_draw_when_the_sport_forbids_it():
    try:
        resolve_result({"home_score": 5, "away_score": 5}, "p1", "p2", {"allow_draw": False})
    except ValueError as exc:
        assert "draw" in str(exc).lower()
    else:
        raise AssertionError("a tied result should have been rejected")


def test_standings_order_and_points():
    field = entries(3)
    matches = [
        {"stage": "league", "status": "completed", "round": 1, "slot": 1, "is_draw": False,
         "home": {"participant_id": "p1"}, "away": {"participant_id": "p2"},
         "home_score": 10, "away_score": 4, "winner_id": "p1"},
        {"stage": "league", "status": "completed", "round": 2, "slot": 1, "is_draw": False,
         "home": {"participant_id": "p2"}, "away": {"participant_id": "p3"},
         "home_score": 10, "away_score": 8, "winner_id": "p2"},
        {"stage": "league", "status": "completed", "round": 3, "slot": 1, "is_draw": False,
         "home": {"participant_id": "p1"}, "away": {"participant_id": "p3"},
         "home_score": 10, "away_score": 2, "winner_id": "p1"},
    ]
    table = compute(field, matches)
    assert [row["participant_id"] for row in table] == ["p1", "p2", "p3"]
    assert table[0]["points"] == 6 and table[0]["diff"] == 14
    assert table[0]["rank"] == 1 and table[0]["form"] == ["W", "W"]


def test_standings_counts_draws_and_byes():
    field = entries(2)
    matches = [
        {"stage": "league", "status": "completed", "round": 1, "slot": 1, "is_draw": True,
         "home": {"participant_id": "p1"}, "away": {"participant_id": "p2"},
         "home_score": 3, "away_score": 3, "winner_id": None},
        {"stage": "league", "status": "bye", "round": 2, "slot": 1, "is_draw": False,
         "home": {"participant_id": "p2"}, "away": {"participant_id": None}, "winner_id": "p2"},
    ]
    table = compute(field, matches)
    by_id = {row["participant_id"]: row for row in table}
    assert by_id["p1"]["draws"] == 1 and by_id["p1"]["points"] == 1
    assert by_id["p2"]["points"] == 4 and by_id["p2"]["played"] == 2


def test_scoring_rejects_draw_in_knockout_stages():
    try:
        resolve_result({"home_score": 2, "away_score": 2}, "p1", "p2", {"allow_draw": True}, stage="main")
    except ValueError as exc:
        assert "knockout" in str(exc).lower()
    else:
        raise AssertionError("a draw in knockout should have been rejected")


def test_scoring_rejects_tied_sets():
    try:
        resolve_result({"sets": [{"home": 21, "away": 21}]}, "p1", "p2", {"mode": "sets", "allow_draw": False})
    except ValueError as exc:
        assert "tie" in str(exc).lower()
    else:
        raise AssertionError("a tied set should have been rejected")


def test_swiss_odd_field_gives_bye_to_lowest_seed():
    plans = swiss.generate_round(entries(7), round_no=1, seeding="seeded")
    bye = next(p for p in plans if p["status"] == "bye")
    assert bye["home"]["participant_id"] == "p7"


def test_swiss_backtracking_avoids_greedy_rematch():
    field = entries(4)
    # p1 already played p2 and p3, so only p1-p4 (leaving p2-p3) works.
    # If p2-p3 was NOT played, greedy would pick p1-p4 fine; test where greedy fails:
    # pool=[p1,p2,p3,p4]; p1 has played p2 (greedy picks p1-p3 -> leaves p2-p4).
    # Make p2-p4 already played too! Greedy picks p1-p3 and forces p2-p4 rematch;
    # backtracking picks p1-p4 and p2-p3 (0 rematches).
    played = {("p1", "p2"), ("p2", "p4")}
    plans = swiss.generate_round(field, round_no=3, played=played, ranked=["p1", "p2", "p3", "p4"])
    pairs = {tuple(sorted((p["home"]["participant_id"], p["away"]["participant_id"]))) for p in plans}
    assert pairs & played == set()
    assert pairs == {("p1", "p4"), ("p2", "p3")}


def test_groups_knockout_supports_double_elimination():
    plans = groups_knockout.generate(
        entries(8), groups_count=2, advance_per_group=2, knockout_format="double_elimination"
    )
    assert any(p["stage"] == "losers" for p in plans)
    assert any(p["stage"] == "grand_final" for p in plans)
