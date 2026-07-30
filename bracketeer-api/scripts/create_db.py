#!/usr/bin/env python
"""Create the Bracketeer database: collections, validators, indexes, sports.

    python scripts/create_db.py               # create or update in place
    python scripts/create_db.py --drop        # wipe the database first
    python scripts/create_db.py --with-admin  # also create the seed admin user

Reads MONGODB_URI and MONGODB_DB from the environment or .env.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import settings  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.mongo import INDEXES, close_client, get_client  # noqa: E402
from app.db.schema import VALIDATORS  # noqa: E402
from app.models.common import now  # noqa: E402

CATALOGUE = Path(__file__).with_name("sports_catalogue.json")


async def create(drop: bool, with_admin: bool) -> None:
    client = get_client()
    if drop:
        await client.drop_database(settings.mongodb_db)
        print(f"dropped database {settings.mongodb_db}")

    db = client[settings.mongodb_db]
    existing = set(await db.list_collection_names())

    for name, validator in VALIDATORS.items():
        if name in existing:
            await db.command({"collMod": name, "validator": validator, "validationLevel": "moderate"})
            print(f"updated validator: {name}")
        else:
            await db.create_collection(name, validator=validator, validationLevel="moderate")
            print(f"created collection: {name}")

    for name, specs in INDEXES.items():
        for keys, options in specs:
            index = await db[name].create_index(keys, **options)
            print(f"index ready: {name}.{index}")

    sports = json.loads(CATALOGUE.read_text())
    for sport in sports:
        await db.sports.update_one({"key": sport["key"]}, {"$set": sport}, upsert=True)
    print(f"sports catalogue: {await db.sports.count_documents({})} entries")

    if with_admin:
        email = os.getenv("SEED_ADMIN_EMAIL", "admin@bracketeer.app")
        password = os.getenv("SEED_ADMIN_PASSWORD", "bracketeer123")
        await db.users.update_one(
            {"email": email},
            {
                "$set": {
                    "name": "Bracketeer Admin",
                    "email": email,
                    "handle": "admin",
                    "role": "admin",
                    "password_hash": hash_password(password),
                    "avatar_color": "#2A3AE0",
                },
                "$setOnInsert": {"created_at": now()},
            },
            upsert=True,
        )
        print(f"admin ready: {email} / {password}")

    print(f"\nBracketeer database '{settings.mongodb_db}' is ready at {settings.mongodb_uri}")
    await close_client()


def main() -> None:
    parser = argparse.ArgumentParser(description="Set up the Bracketeer MongoDB database")
    parser.add_argument("--drop", action="store_true", help="Delete the database before creating it")
    parser.add_argument("--with-admin", action="store_true", help="Create the seed admin account")
    args = parser.parse_args()
    asyncio.run(create(args.drop, args.with_admin))


if __name__ == "__main__":
    main()
