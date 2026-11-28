import enum


class UserRole(str, enum.Enum):
    teacher = "teacher"
    student = "student"


class AssessmentStatus(str, enum.Enum):
    draft = "draft"
    published = "published"
    closed = "closed"


class SubmissionStatus(str, enum.Enum):
    awaiting_follow_up = "awaiting_follow_up"
    completed = "completed"


class EvidenceStatus(str, enum.Enum):
    demonstrated = "demonstrated"
    incomplete = "incomplete"
    misconception = "misconception"
    uncertain = "uncertain"


class ClaimClassification(str, enum.Enum):
    supported = "supported"
    partial = "partial"
    contradicted = "contradicted"
    unrelated = "unrelated"


class RelationType(str, enum.Enum):
    prerequisite = "prerequisite"
    related = "related"
    contrasts = "contrasts"
