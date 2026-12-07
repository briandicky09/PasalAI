from dataclasses import dataclass
from typing import Literal

PlanCode = Literal["FREE", "PRO", "TEAM", "ENTERPRISE"]


@dataclass(frozen=True)
class PlanDefinition:
    plan_code: PlanCode
    name: str
    tagline: str
    monthly_price_idr: int
    annual_price_idr: int
    max_documents: int
    max_ai_queries_per_month: int
    max_members: int
    compliance_export_enabled: bool
    contact_sales: bool
    features: tuple[str, ...]


PLAN_CATALOG: dict[str, PlanDefinition] = {
    "FREE": PlanDefinition(
        plan_code="FREE",
        name="Gratis (Starter)",
        tagline="Untuk eksplorasi awal tim HR, hukum, dan pemilik bisnis.",
        monthly_price_idr=0,
        annual_price_idr=0,
        max_documents=10,
        max_ai_queries_per_month=100,
        max_members=5,
        compliance_export_enabled=True,
        contact_sales=False,
        features=(
            "Hingga 10 dokumen regulasi & SOP aktif",
            "100 pertanyaan AI dengan sitasi per bulan",
            "Hingga 5 anggota workspace",
            "Pustaka Regulasi Indonesia & cek dampak SOP",
            "Ekspor laporan PDF/DOCX",
        ),
    ),
    "PRO": PlanDefinition(
        plan_code="PRO",
        name="Pro Compliance",
        tagline="Untuk konsultan, praktisi HR, dan divisi kepatuhan aktif.",
        monthly_price_idr=299_000,
        annual_price_idr=2_990_000,
        max_documents=100,
        max_ai_queries_per_month=1_500,
        max_members=10,
        compliance_export_enabled=True,
        contact_sales=False,
        features=(
            "Hingga 100 dokumen regulasi & SOP aktif",
            "1.500 pertanyaan AI dengan sitasi per bulan",
            "Hingga 10 anggota workspace",
            "Analisis kesenjangan SOP & checklist remediasi penuh",
            "Ekspor laporan kepatuhan PDF & DOCX berstempel",
        ),
    ),
    "TEAM": PlanDefinition(
        plan_code="TEAM",
        name="Tim & Organisasi",
        tagline="Kolaborasi lintas departemen HR, Legal, Compliance, dan Operasional.",
        monthly_price_idr=899_000,
        annual_price_idr=8_990_000,
        max_documents=500,
        max_ai_queries_per_month=6_000,
        max_members=35,
        compliance_export_enabled=True,
        contact_sales=False,
        features=(
            "Hingga 500 dokumen regulasi & SOP aktif",
            "6.000 pertanyaan AI dengan sitasi per bulan",
            "Hingga 35 anggota lintas divisi + RBAC lengkap",
            "Audit log & pemantauan perubahan regulasi prioritas",
            "Ekspor laporan PDF/DOCX & invoice terpusat",
        ),
    ),
    "ENTERPRISE": PlanDefinition(
        plan_code="ENTERPRISE",
        name="Enterprise",
        tagline="Kebutuhan korporasi besar, SLA khusus, dan deployment terdedikasi.",
        monthly_price_idr=0,
        annual_price_idr=0,
        max_documents=5_000,
        max_ai_queries_per_month=50_000,
        max_members=250,
        compliance_export_enabled=True,
        contact_sales=True,
        features=(
            "Kapasitas dokumen, kueri AI, dan kursi tim khusus",
            "SLA operasional & onboarding tim internal",
            "Konfigurasi retensi data & keamanan korporasi",
            "Integrasi OCR dan peninjauan kontrak khusus",
        ),
    ),
}

_ORDERED_PLAN_CODES: tuple[PlanCode, ...] = ("FREE", "PRO", "TEAM", "ENTERPRISE")


def list_plans() -> list[PlanDefinition]:
    return [PLAN_CATALOG[code] for code in _ORDERED_PLAN_CODES]


def get_plan(plan_code: str) -> PlanDefinition:
    normalized = (plan_code or "FREE").strip().upper()
    return PLAN_CATALOG.get(normalized, PLAN_CATALOG["FREE"])


def calculate_plan_amount_idr(plan_code: str, billing_cycle: str) -> int:
    plan = get_plan(plan_code)
    if billing_cycle.upper() == "ANNUAL":
        return plan.annual_price_idr
    return plan.monthly_price_idr
