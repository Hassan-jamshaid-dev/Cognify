from collections import defaultdict

from pydantic import BaseModel, Field

from app.models.enums import EvidenceStatus


class InsightExample(BaseModel):
    student_name: str
    quote: str
    status: EvidenceStatus
    submission_id: str


class ConceptInsight(BaseModel):
    concept_id: str
    concept_name: str
    description: str
    assessed_count: int
    demonstrated: int
    incomplete: int
    misconception: int
    uncertain: int
    finding: str
    intervention: str
    examples: list[InsightExample] = Field(default_factory=list)


class PatternInsight(BaseModel):
    key: str
    name: str
    description: str
    count: int
    intervention: str
    examples: list[InsightExample] = Field(default_factory=list)


class ClassroomInsightReport(BaseModel):
    concepts: list[ConceptInsight]
    patterns: list[PatternInsight]
    headline: str | None = None
    detail: str | None = None
    focus_concept_id: str | None = None
    focus_concept_name: str | None = None


class EvidenceRow(BaseModel):
    concept_id: str
    concept_name: str
    description: str
    probe_question: str
    status: EvidenceStatus
    student_name: str
    quote: str
    submission_id: str
    misconception_key: str | None = None
    misconception_name: str | None = None
    misconception_description: str | None = None
    intervention: str | None = None


def _finding(name: str, demonstrated: int, incomplete: int, misconception: int, uncertain: int, mis_description: str | None) -> str:
    total = demonstrated + incomplete + misconception + uncertain
    if total == 0:
        return f"No explanations have been assessed for {name} yet."
    if misconception >= 2 and mis_description:
        return f"{misconception} explanations include evidence of a possible misconception: {mis_description}"
    if misconception == 1 and mis_description and misconception >= incomplete:
        return f"One explanation includes evidence of a possible misconception: {mis_description}"
    weak = incomplete + uncertain
    if weak >= 2 and weak >= demonstrated:
        return (
            f"Several explanations do not yet show {name}. "
            f"{uncertain} had too little evidence to classify, and {incomplete} showed only part of the idea."
        )
    if demonstrated == total:
        return f"Every assessed explanation so far shows evidence of {name}."
    return f"{demonstrated} of {total} explanations show evidence of {name}. The others are incomplete, uncertain, or suggest a different idea."


def _intervention(name: str, probe: str, misconception: int, incomplete: int, uncertain: int, stored: str | None) -> str:
    if misconception >= 1 and stored:
        return stored
    if probe:
        return f"Revisit {name} with a concrete example. A question that gathers more evidence: {probe}"
    if incomplete + uncertain > 0:
        return f"Ask students to explain {name} with an everyday example, including what happens and why."
    return f"Keep using examples that ask students to explain {name} in their own words."


def _headline(name: str, demonstrated: int, incomplete: int, misconception: int, uncertain: int) -> str:
    if misconception >= 2 and misconception >= incomplete:
        return f"A repeated misconception may be showing up around {name}."
    if incomplete + uncertain >= 2:
        return f"Many explanations miss {name}."
    if misconception == 1:
        return f"One explanation suggests a different idea about {name}."
    return f"Evidence so far is strongest around {name}."


def analyze_classroom(rows: list[EvidenceRow]) -> ClassroomInsightReport:
    grouped: dict[str, list[EvidenceRow]] = defaultdict(list)
    for row in rows:
        grouped[row.concept_id].append(row)
    concepts: list[ConceptInsight] = []
    patterns: dict[str, PatternInsight] = {}
    for concept_id, items in grouped.items():
        counts = {status: 0 for status in EvidenceStatus}
        for item in items:
            counts[item.status] += 1
        mis_rows = [item for item in items if item.misconception_description]
        top_mis = mis_rows[0] if mis_rows else None
        examples = [
            InsightExample(
                student_name=item.student_name,
                quote=item.quote,
                status=item.status,
                submission_id=item.submission_id,
            )
            for item in items
            if item.status != EvidenceStatus.demonstrated
        ][:3]
        if not examples:
            examples = [
                InsightExample(
                    student_name=items[0].student_name,
                    quote=items[0].quote,
                    status=items[0].status,
                    submission_id=items[0].submission_id,
                )
            ]
        concepts.append(
            ConceptInsight(
                concept_id=concept_id,
                concept_name=items[0].concept_name,
                description=items[0].description,
                assessed_count=len(items),
                demonstrated=counts[EvidenceStatus.demonstrated],
                incomplete=counts[EvidenceStatus.incomplete],
                misconception=counts[EvidenceStatus.misconception],
                uncertain=counts[EvidenceStatus.uncertain],
                finding=_finding(
                    items[0].concept_name,
                    counts[EvidenceStatus.demonstrated],
                    counts[EvidenceStatus.incomplete],
                    counts[EvidenceStatus.misconception],
                    counts[EvidenceStatus.uncertain],
                    top_mis.misconception_description if top_mis else None,
                ),
                intervention=_intervention(
                    items[0].concept_name,
                    items[0].probe_question,
                    counts[EvidenceStatus.misconception],
                    counts[EvidenceStatus.incomplete],
                    counts[EvidenceStatus.uncertain],
                    top_mis.intervention if top_mis else None,
                ),
                examples=examples,
            )
        )
        for item in items:
            if item.status != EvidenceStatus.misconception or not item.misconception_key:
                continue
            pattern = patterns.get(item.misconception_key)
            example = InsightExample(
                student_name=item.student_name,
                quote=item.quote,
                status=item.status,
                submission_id=item.submission_id,
            )
            if pattern is None:
                patterns[item.misconception_key] = PatternInsight(
                    key=item.misconception_key,
                    name=item.misconception_name or "Misconception",
                    description=item.misconception_description or "",
                    count=1,
                    intervention=item.intervention or "",
                    examples=[example],
                )
            else:
                pattern.count += 1
                if len(pattern.examples) < 3:
                    pattern.examples.append(example)
    concepts.sort(key=lambda item: (item.misconception * 2 + item.incomplete + item.uncertain, item.assessed_count), reverse=True)
    focus = next((item for item in concepts if item.incomplete + item.uncertain + item.misconception >= 2), None)
    if focus is None and concepts:
        focus = concepts[0] if concepts[0].assessed_count else None
    headline = None
    detail = None
    focus_id = None
    focus_name = None
    if focus and focus.assessed_count:
        headline = _headline(focus.concept_name, focus.demonstrated, focus.incomplete, focus.misconception, focus.uncertain)
        detail = focus.finding
        focus_id = focus.concept_id
        focus_name = focus.concept_name
    return ClassroomInsightReport(
        concepts=concepts,
        patterns=sorted(patterns.values(), key=lambda item: item.count, reverse=True),
        headline=headline,
        detail=detail,
        focus_concept_id=focus_id,
        focus_concept_name=focus_name,
    )
