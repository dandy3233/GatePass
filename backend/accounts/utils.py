"""Phone number normalization and validation helpers for GatePass."""

import re


def normalize_phone_number(raw: str) -> str:
    """
    Normalize Ethiopian and E.164 phone numbers to +2519XXXXXXXX / +2517XXXXXXXX format.

    Accepts:
      - 911223344 / 711223344
      - 0911223344 / 0711223344
      - 251911223344 / +251911223344
      - International E.164 numbers (+[country][digits], 8..15 digits)
    """
    cleaned = re.sub(r"[\s\-().]", "", raw.strip())
    if not cleaned:
        raise ValueError("Phone number is required.")

    if re.fullmatch(r"[79]\d{8}", cleaned):
        return f"+251{cleaned}"

    if re.fullmatch(r"0[79]\d{8}", cleaned):
        return f"+251{cleaned[1:]}"

    if re.fullmatch(r"251[79]\d{8}", cleaned):
        return f"+{cleaned}"

    if re.fullmatch(r"\+251[79]\d{8}", cleaned):
        return cleaned

    if re.fullmatch(r"\+[1-9]\d{7,14}", cleaned):
        return cleaned

    raise ValueError(
        "Enter a valid Ethiopian mobile number (e.g. 911223344, 0911223344, or +251911223344)."
    )
