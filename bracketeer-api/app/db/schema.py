"""JSON schema validators applied to each collection.

Kept in one place so `scripts/create_db.py` and `scripts/init_mongo.js` describe
the same database. Validation runs at "moderate" level: existing documents are
never rejected retroactively, new writes must fit.
"""

USER_SCHEMA = {
    "$jsonSchema": {
        "bsonType": "object",
        "required": ["name", "email", "password_hash", "role"],
        "properties": {
            "name": {"bsonType": "string", "minLength": 2},
            "email": {"bsonType": "string", "pattern": r"^.+@.+\..+$"},
            "handle": {"bsonType": ["string", "null"]},
            "password_hash": {"bsonType": "string"},
            "role": {"enum": ["admin", "organizer", "player"]},
            "avatar_color": {"bsonType": ["string", "null"]},
            "created_at": {"bsonType": ["date", "null"]},
        },
    }
}

SPORT_SCHEMA = {
    "$jsonSchema": {
        "bsonType": "object",
        "required": ["key", "name", "scoring"],
        "properties": {
            "key": {"bsonType": "string"},
            "name": {"bsonType": "string"},
            "icon": {"bsonType": ["string", "null"]},
            "team_size": {"bsonType": "int"},
            "default_format": {"bsonType": "string"},
            "scoring": {
                "bsonType": "object",
                "required": ["unit", "mode"],
                "properties": {
                    "unit": {"bsonType": "string"},
                    "mode": {"enum": ["single", "sets"]},
                    "sets_to_win": {"bsonType": ["int", "null"]},
                    "target_score": {"bsonType": ["int", "null"]},
                    "allow_draw": {"bsonType": "bool"},
                    "points_win": {"bsonType": "int"},
                    "points_draw": {"bsonType": "int"},
                    "points_loss": {"bsonType": "int"},
                    "tiebreakers": {"bsonType": "array", "items": {"bsonType": "string"}},
                },
            },
        },
    }
}

TEAM_SCHEMA = {
    "$jsonSchema": {
        "bsonType": "object",
        "required": ["name", "slug", "sport_key"],
        "properties": {
            "name": {"bsonType": "string", "minLength": 2},
            "slug": {"bsonType": "string"},
            "sport_key": {"bsonType": "string"},
            "captain_id": {"bsonType": ["string", "null"]},
            "member_ids": {"bsonType": "array", "items": {"bsonType": "string"}},
            "color": {"bsonType": ["string", "null"]},
            "home_venue": {"bsonType": ["string", "null"]},
            "created_by": {"bsonType": ["string", "null"]},
            "created_at": {"bsonType": ["date", "null"]},
        },
    }
}

TOURNAMENT_SCHEMA = {
    "$jsonSchema": {
        "bsonType": "object",
        "required": ["name", "slug", "sport_key", "format", "status", "participants"],
        "properties": {
            "name": {"bsonType": "string", "minLength": 3},
            "slug": {"bsonType": "string"},
            "sport_key": {"bsonType": "string"},
            "format": {
                "enum": [
                    "round_robin",
                    "single_elimination",
                    "double_elimination",
                    "swiss",
                    "groups_knockout",
                    "ladder",
                ]
            },
            "participant_type": {"enum": ["team", "player"]},
            "status": {"enum": ["draft", "ready", "in_progress", "completed", "cancelled"]},
            "venue": {"bsonType": ["string", "null"]},
            "starts_at": {"bsonType": ["date", "null"]},
            "config": {"bsonType": "object"},
            "participants": {
                "bsonType": "array",
                "items": {
                    "bsonType": "object",
                    "required": ["name"],
                    "properties": {
                        "pid": {"bsonType": "string"},
                        "ref_id": {"bsonType": ["string", "null"]},
                        "type": {"enum": ["team", "player"]},
                        "name": {"bsonType": "string"},
                        "seed": {"bsonType": ["int", "null"]},
                        "color": {"bsonType": ["string", "null"]},
                    },
                },
            },
        },
    }
}

MATCH_SCHEMA = {
    "$jsonSchema": {
        "bsonType": "object",
        "required": ["tournament_id", "stage", "round", "slot", "status", "home", "away"],
        "properties": {
            "tournament_id": {"bsonType": "objectId"},
            "stage": {"enum": ["group", "league", "main", "losers", "grand_final", "third_place"]},
            "group": {"bsonType": ["string", "null"]},
            "round": {"bsonType": "int"},
            "round_name": {"bsonType": "string"},
            "slot": {"bsonType": "int"},
            "status": {"enum": ["pending", "scheduled", "live", "completed", "walkover", "bye"]},
            "home_score": {"bsonType": ["int", "null"]},
            "away_score": {"bsonType": ["int", "null"]},
            "sets": {"bsonType": "array"},
            "winner_id": {"bsonType": ["string", "null"]},
            "loser_id": {"bsonType": ["string", "null"]},
            "is_draw": {"bsonType": "bool"},
            "court": {"bsonType": ["string", "null"]},
            "scheduled_at": {"bsonType": ["date", "null"]},
            "completed_at": {"bsonType": ["date", "null"]},
            "next_match_id": {"bsonType": ["objectId", "null"]},
            "next_slot": {"bsonType": ["string", "null"]},
            "loser_next_match_id": {"bsonType": ["objectId", "null"]},
            "loser_next_slot": {"bsonType": ["string", "null"]},
        },
    }
}

VALIDATORS = {
    "users": USER_SCHEMA,
    "sports": SPORT_SCHEMA,
    "teams": TEAM_SCHEMA,
    "tournaments": TOURNAMENT_SCHEMA,
    "matches": MATCH_SCHEMA,
}
