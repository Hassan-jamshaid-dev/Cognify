import re

GLUE = {
    "a",
    "an",
    "the",
    "to",
    "of",
    "and",
    "or",
    "in",
    "on",
    "for",
    "with",
    "their",
    "his",
    "her",
    "its",
    "they",
    "them",
    "it",
    "is",
    "are",
    "was",
    "were",
    "be",
    "because",
    "that",
    "this",
    "those",
    "these",
    "when",
    "as",
    "at",
    "by",
    "from",
    "into",
    "about",
    "so",
    "if",
    "than",
    "then",
    "just",
    "before",
    "after",
    "during",
    "whole",
    "time",
}

SYNONYMS = {
    "keeps": "keep",
    "keeping": "keep",
    "kept": "keep",
    "continues": "continue",
    "continued": "continue",
    "continuing": "continue",
    "wants": "want",
    "wanted": "want",
    "wanting": "want",
    "moving": "move",
    "moves": "move",
    "moved": "move",
    "motion": "move",
    "passenger": "person",
    "passengers": "person",
    "rider": "person",
    "riders": "person",
    "body": "person",
    "bodies": "person",
    "seatbelt": "seatbelt",
    "seatbelts": "seatbelt",
    "belt": "seatbelt",
    "belts": "seatbelt",
    "slows": "slow",
    "slowing": "slow",
    "slowed": "slow",
    "stops": "stop",
    "stopping": "stop",
    "stopped": "stop",
    "changes": "change",
    "changed": "change",
    "changing": "change",
    "pushes": "push",
    "pushing": "push",
    "pushed": "push",
    "pulls": "pull",
    "pulling": "pull",
    "pulled": "pull",
    "forces": "force",
    "forced": "force",
    "forcing": "force",
    "applies": "apply",
    "applied": "apply",
    "applying": "apply",
    "requires": "require",
    "required": "require",
    "requiring": "require",
    "needs": "need",
    "needed": "need",
    "needing": "need",
    "brakes": "brake",
    "braking": "brake",
    "braked": "brake",
    "objects": "object",
    "throws": "throw",
    "threw": "throw",
    "thrown": "throw",
    "velocity": "speed",
}


def preprocess(text: str) -> str:
    lowered = text.lower().replace("’", "'")
    lowered = lowered.replace("seat-belt", "seatbelt").replace("seat belt", "seatbelt")
    return lowered.replace("'", "")


def canon(token: str) -> str:
    return SYNONYMS.get(token, token)


def tokens(text: str) -> list[str]:
    return [canon(token) for token in re.findall(r"[a-z0-9]+", preprocess(text))]


def content_tokens(text: str) -> list[str]:
    return [token for token in tokens(text) if token not in GLUE and len(token) > 2]


def phrase_matches(text: str, phrase: str) -> bool:
    hay = [token for token in tokens(text) if token not in GLUE]
    needle = [token for token in tokens(phrase) if token not in GLUE]
    if not needle or not hay:
        return False
    limit = len(hay)
    for start in range(limit):
        if hay[start] != needle[0]:
            continue
        cursor = start
        found = True
        for expected in needle[1:]:
            match_at = None
            steps = 0
            probe = cursor + 1
            while probe < limit and steps <= 4:
                steps += 1
                if hay[probe] == expected:
                    match_at = probe
                    break
                probe += 1
            if match_at is None:
                found = False
                break
            cursor = match_at
        if found:
            return True
    return False


def first_match(text: str, phrases: list[str]) -> str | None:
    for phrase in phrases:
        if phrase and phrase_matches(text, phrase):
            return phrase
    return None


def sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return [part.strip() for part in parts if part.strip()]


def evidence_sentence(text: str, phrase: str) -> str:
    for sentence in sentences(text):
        if phrase_matches(sentence, phrase):
            return sentence[:400]
    compact = " ".join(text.split())
    return compact[:400]
