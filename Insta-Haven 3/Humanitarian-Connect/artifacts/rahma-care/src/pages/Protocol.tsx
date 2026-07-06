import React, { useState, useId, useEffect } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import SovereignSection from "@/components/brand/SovereignSection";
import GazaMotif from "@/components/brand/GazaMotif";
import HorizonDivider from "@/components/brand/HorizonDivider";
import EcosystemSection from "@/components/sections/EcosystemSection";
import Manifesto from "@/components/brand/Manifesto";
import EcosystemGateway from "@/components/brand/EcosystemGateway";
import TriagePreview from "@/components/brand/TriagePreview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  ArrowUpRight,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Lock,
  Accessibility,
  Globe2,
  Cpu,
  Layers,
  Users,
  Activity,
  Eye,
  Mic,
  Hand,
  HeartPulse,
  Building2,
  HandHeart,
  Baby,
  CheckCircle2,
  KeyRound,
  Database,
  Wifi,
  CloudCog,
  Network,
  ScanFace,
  CircleDot,
  Quote,
  Briefcase,
  Landmark,
  Workflow,
  Radio,
  Layers3,
  Fingerprint,
  GitBranch,
  Send,
  Map,
  Flag,
  Rocket,
  Target,
  XCircle,
  ArrowDown,
} from "lucide-react";
import { useReveal } from "@/hooks/useReveal";
import { useLanguage } from "@/lib/i18n";

function useT() {
  return useLanguage().t;
}

/* ============================================================ */
/* Bilingual content dictionary                                  */
/* ============================================================ */

type HomeContent = typeof HOME_EN;

const HOME_EN = {
  hero: {
    tag: "Born in Gaza · The Humanitarian Operating System for fragile contexts",
    titleA: "One sovereign identity",
    titleB: "for every person the world is trying to reach.",
    sub: "BuildersPalestine is a Humanitarian Operating System being built in Gaza — a sovereign identity, trust, access and coordination layer for institutions responding in crisis. Verified once, recognized through consent, audited end-to-end — so families in crisis are never re-registered, never duplicated, and never lost between organizations.",
    ctaPartner: "Request partnership",
    ctaExplore: "Explore the platform",
    trust1: "Consent-bound · zero data resale",
    trust2: "WCAG 2.1 AA target · semantic-first",
    trust3: "Open, interoperable by design",
  },
  preview: {
    url: "id.builderspalestine.com / verified-profile",
    verifiedIdentity: "Verified identity",
    person: "Ahmed Ashraf — beneficiary",
    aiVerified: "AI-verified",
    rows: [
      { k: "Identity hash", v: "rc:0x8a4f…91b2", mono: true },
      { k: "Recognized by", v: "12 partner organizations", mono: false },
      { k: "Region", v: "Gaza North · Camp 4", mono: false },
      { k: "Last verification", v: "2 minutes ago", mono: false, strong: true },
    ],
    okVoice: "Voice OK",
    okImage: "Image OK",
    okConsent: "Consent OK",
    networkLabel: "Recognition network",
    networkTitle: "Mutual recognition across 12 organizations",
    nodes: ["WHO", "UNRWA", "Local NGO", "Field clinic", "Donor", "Volunteer"],
  },
  trustbar: [
    "Built for Gaza",
    "WCAG 2.1 AA target",
    "Scrypt password hashing",
    "Bearer-token sessions",
    "8-role RBAC",
    "Append-only audit log",
    "PostgreSQL · parameterized",
    "OpenAPI spec",
  ],
  entry: {
    eyebrow: "Entry routing",
    title: "Find your way in. One screen, six audiences, one shared honest readiness reference.",
    sub: "BuildersPalestine is one platform read by very different rooms. This strip routes each serious audience to the section that matters first, names the wrong place to start, and gives a single contact — so a mixed table can read the same site without talking past each other.",
    routes: [
      { role: "NGO operator",          start: "Service Access Gateway",       startAnchor: "#access-gateway", also: "Pilot value matrix",    alsoAnchor: "#pilot-value", contact: "pilots@builderspalestine.com",  wrong: "Do not start with funder transparency — that is paired, not lead." },
      { role: "Funder · oversight",    start: "Rollout packages (PKG-04)",    startAnchor: "#rollout",        also: "Governance ledger",     alsoAnchor: "#governance",  contact: "pilots@builderspalestine.com",  wrong: "Do not start at the dashboards — they are partner-scoped, not funder-scoped." },
      { role: "Technical reviewer",    start: "System architecture",          startAnchor: "#sys-arch",       also: "Capability matrix",     alsoAnchor: "#exec-ready",  contact: "review@builderspalestine.com",  wrong: "Do not start at the marketing positioning — start at the layers." },
      { role: "Institutional evaluator", start: "Execution readiness",        startAnchor: "#exec-ready",     also: "Rollout maturity ladder", alsoAnchor: "#rollout",   contact: "review@builderspalestine.com",  wrong: "Do not start at the demo — start at what we refuse to ship." },
      { role: "Executive · decision-maker", start: "Reviewer map",            startAnchor: "#reviewer-map",   also: "Pilot brief",           alsoAnchor: "#pilot",       contact: "demo@builderspalestine.com",    wrong: "Do not start at the architecture deep-dive — read the map first." },
      { role: "Pilot partner",         start: "Pilot brief",                  startAnchor: "#pilot",          also: "Pilot value matrix",    alsoAnchor: "#pilot-value", contact: "pilots@builderspalestine.com",  wrong: "Do not start at the public services directory — that is the surface, not the scope." },
    ],
    routeLabels: { start: "Start here", also: "Then read", contact: "Routed contact", wrong: "Wrong start" },
    readinessLabel: "Shared honest readiness reference",
    readinessNote: "Every capability on this site carries a published status — Live, MVP, Pilot-ready, or Roadmap — in the capability matrix in Execution readiness. Nothing on this page is presented as further along than its row in that matrix. Refusals are surfaced like successes.",
    readinessLink: { href: "#exec-ready", text: "Open the capability matrix" },
  },

  reviewerMap: {
    spec: {
      protocolId: "RC-REVIEWER-MAP",
      version: "v1.0",
      status: "GUIDE",
      layer: "L-GUIDE · START HERE",
      origin: "GAZA · 31.5°N · 34.4°E",
      classification: "ORIENTATION · NAVIGABLE INDEX",
      labels: {
        protocol: "Reviewer map",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Classification",
        sectionLabel: "Map",
      },
    },
    eyebrow: "Start here — guided reviewer map",
    title: "If you have eight minutes, this is the path through BuildersPalestine.",
    sub: "BuildersPalestine is published as seven spec sheets, not as a marketing site. This map is the start-here index for grant reviewers, partners, funders, and judges. It tells you what BuildersPalestine is in one paragraph, gives you the seven flagships with their protocol IDs and statuses, and points you to the right section depending on the question you came to answer. Honesty contract at the bottom — every claim is labeled Live, Roadmap, or Demo.",
    summaryTitle: "What BuildersPalestine is, in one paragraph.",
    summaryBody: "BuildersPalestine is a humanitarian operating system originating in Gaza. It exists so that a person, once recognized, is never re-registered, never re-disclosed, and never silently lost between institutions. It is published as a spec — Identity, Coordination (Humanitarian SWIFT), AI Operations, Multi-Role Architecture, Service Access Gateway, Infrastructure, Governance — and shipped only when each layer's consent, audit, and human-review scaffolding is in place. Live surfaces today are real. Roadmap layers are explicitly labeled.",
    flagshipsTitle: "The seven flagships.",
    flagshipsSub: "Each flagship is a protocol with an ID, a version, a status, and an OS layer. Open one and you get a spec-sheet view: framework, structure, controls, governance footer.",
    flagshipsHeaders: {
      id: "Protocol ID",
      name: "Flagship",
      layer: "OS layer",
      status: "Status",
      proves: "What it proves",
      jump: "Jump",
    },
    flagships: [
      { id: "RC-COORD-PROTO", name: "Humanitarian SWIFT", layer: "L05 · Coordination", status: "phase2" as const, statusLabel: "Roadmap", proves: "Inter-institutional case routing under scoped consent — one envelope, four scoped actors, no actor sees the full case.", anchor: "#how-it-works" },
      { id: "RC-AIOPS", name: "AI Operations Center", layer: "L04 · Intelligence", status: "phase2" as const, statusLabel: "Partial", proves: "Transparent rule-based triage with mandatory human review — no opaque scoring, no automated denial.", anchor: "#ai" },
      { id: "RC-ROLE-MATRIX", name: "Multi-Role Architecture", layer: "L00 · Institutional Actors", status: "live" as const, statusLabel: "Live", proves: "Eight enforced roles with separation of duties — codified in the running RBAC.", anchor: "#roles" },
      { id: "RC-ACCESS-GW", name: "Service Access Gateway", layer: "L03 · Access", status: "phase2" as const, statusLabel: "Partial", proves: "Seven service domains, a single five-step access flow, and six refusal-safe principles.", anchor: "#access-gateway" },
      { id: "RC-INFRA-STACK", name: "Infrastructure & Resilience", layer: "L-INFRA · Platform", status: "phase2" as const, statusLabel: "Partial", proves: "Real architecture posture — nine technology layers, deployment principles, fragile-environment resilience.", anchor: "#infrastructure" },
      { id: "RC-GOV-LEDGER", name: "Governance & Accountability", layer: "L-GOV · Oversight", status: "phase2" as const, statusLabel: "Partial", proves: "Eight verifiable controls — RBAC, audit log, scoped consent, refusal records, independent review on the path.", anchor: "#governance" },
      { id: "RC-SCENARIOS", name: "Scenario Walkthroughs", layer: "L-DEMO · End-to-end", status: "phase2" as const, statusLabel: "Demo", proves: "Five end-to-end journeys — beneficiary, partner, routed case, funder, voice-first — with audit fact at every step.", anchor: "#scenarios" },
    ],
    questionsTitle: "Read by question.",
    questionsSub: "If you came with a specific question, jump straight to the section that answers it.",
    questions: [
      { q: "I am a grant reviewer — what does BuildersPalestine actually do?", a: "Read the mission, then the Multi-Role Architecture (live, RC-ROLE-MATRIX), then the Scenario Walkthroughs (RC-SCENARIOS).", anchor: "#scenarios" },
      { q: "I am a security reviewer — can I verify the controls?", a: "Read the Infrastructure spec (RC-INFRA-STACK) and the Governance ledger (RC-GOV-LEDGER). Both list every control with status and verification path.", anchor: "#governance" },
      { q: "I am a funder — what protects my funded scope?", a: "Read the Funder Visibility scenario in RC-SCENARIOS §04 and the Funder Confidence section in RC-GOV-LEDGER §03.", anchor: "#governance" },
      { q: "I am a partner organization — how do I onboard?", a: "Read the Partner Intake scenario in RC-SCENARIOS §02 and the Service Access Gateway flow (RC-ACCESS-GW).", anchor: "#access-gateway" },
      { q: "I am a humanitarian leader — why is this an OS, not a product?", a: "Read the OS Architecture Map (L00–L05), then the Humanitarian SWIFT spec (RC-COORD-PROTO §01–§07).", anchor: "#how-it-works" },
      { q: "I have eight minutes — what is the shortest credible read?", a: "(1) Hero, (2) Multi-Role Architecture (live RBAC), (3) Scenario Walkthroughs §03 routed case, (4) Governance ledger §02 controls.", anchor: "#roles" },
    ],
    honestyTitle: "Honesty contract — what is real, what is on the path.",
    honestySub: "Every claim across all seven flagships is labeled. The platform refuses to blur Live and Roadmap. This is the same contract a security or grant reviewer would expect.",
    honestyItems: [
      { label: "Live", tone: "live" as const, body: "Real RBAC with eight roles, hardened auth, append-only audit log, real partnership intake, admin user management, refusal-safe defaults — verifiable in the running product today." },
      { label: "Partial", tone: "phase2" as const, body: "AI Operations Center, Service Access Gateway, Infrastructure posture, Governance controls — frameworks are published; controls labeled Roadmap will ship only when their consent, audit, and human-review scaffolding is in place." },
      { label: "Demo", tone: "phase2" as const, body: "Scenario Walkthroughs use illustrative personas to walk reviewers end-to-end. Personas are explicitly disclosed; every step references real product surfaces or published spec sheets — never a fabricated metric." },
      { label: "Refused", tone: "future" as const, body: "No fake partnerships, no fake live integrations, no SOC 2 claim, no third-party audit claim, no five-nines uptime claim, no donor-CRM data resale — ever." },
    ],
    specFooter: {
      version: "RC-REVIEWER-MAP · v1.0 · GUIDE",
      governance: "This map is a navigation aid, not a claim layer. Every flagship it points to carries its own protocol ID, version, status, and governance footer. If you are reviewing BuildersPalestine on behalf of an institution, follow the map — every link lands on a verifiable spec.",
      contact: "Reviewers requesting a guided walkthrough: write to demo@builderspalestine.com.",
    },
  },

  mission: {
    eyebrow: "The problem we exist to solve",
    title: "Aid arrives. The system loses the person it was meant to reach.",
    p1: "In a single crisis, a family can be re-registered seven times — by the clinic, the food line, the shelter team, the cash transfer program, the medical convoy, the school, the relocation list. Each time, the same trauma. Each time, more delay. Each time, another chance for the most vulnerable to be missed.",
    p2: "BuildersPalestine replaces this fragmentation with a single, AI-verified humanitarian identity — owned by the person, trusted by every organization, designed to work when connectivity, language, literacy and safety are not guaranteed.",
    metrics: [
      { k: "0", l: "Forms a beneficiary fills twice" },
      { k: "1", l: "Identity, recognized everywhere" },
      { k: "100%", l: "Consent-based data flows" },
    ],
  },
  who: {
    eyebrow: "Who it serves",
    title: "Designed for the people humanitarian systems most often fail.",
    sub: "BuildersPalestine is built around the realities of the people who actually arrive — not around the assumptions of the systems built to receive them.",
    items: [
      { title: "Refugees & displaced families", copy: "A portable identity that travels with them across borders, camps, and partner agencies — without losing prior history or eligibility." },
      { title: "War-injured & medically urgent", copy: "Verified medical urgency reaches the right responder first. Triage scoring is built into the identity layer, not bolted on." },
      { title: "Mothers, infants, children", copy: "Vulnerability indicators (pregnancy, infants, dependents) prioritize cases without exposing personal data to non-essential parties." },
      { title: "People with disabilities", copy: "Voice, image, and assisted entry. Screen-reader-first flows. Motor accessibility patterns. Designed for who arrives — not who is easiest." },
      { title: "Elderly & isolated", copy: "Single-step capture, larger interaction targets, family-assisted onboarding. No assumptions about smartphones, signal or speed." },
      { title: "Illiterate & low-literacy users", copy: "Voice-first registration in regional dialects. Pictographic confirmations. Identity built without a single character typed." },
      { title: "Volunteers & field workers", copy: "Lightweight tools to verify, route, and document — even on poor connections. Every action is auditable, every action protects dignity." },
      { title: "NGOs & institutions", copy: "Stop rebuilding the same database every emergency. Connect once to the recognition network and operate with verified, deduplicated identities." },
    ],
  },
  pillars: {
    eyebrow: "Platform pillars",
    title: "Six product foundations behind a single humanitarian standard.",
    sub: "Each pillar is a hardened product surface — not a slide. Together they form the infrastructure international response has been waiting for.",
    items: [
      { title: "One-time global registration", copy: "A person enters the humanitarian system once. Any participating organization can recognize that identity, with explicit consent — anywhere, in any disaster.", meta: "≤ 3 minutes onboarding · works offline-first" },
      { title: "AI-assisted identity verification", copy: "Multimodal verification combines voice signature, image capture, and contextual signals to confirm a unique human — without forcing biometrics that the field cannot safely store.", meta: "Multimodal signals · in-region inference · human-in-the-loop" },
      { title: "Privacy-first secure data infrastructure", copy: "Personal data is encrypted in transit and shared only via consent-bound, scoped tokens. The platform cannot, by design, sell or relinquish what it never centralizes.", meta: "Consent-bound tokens · region-partitioned · append-only audit logs" },
      { title: "Accessibility for all, by architecture", copy: "Voice, image, large-target, low-bandwidth, screen-reader-first flows are not modes — they are the platform. Built for who arrives, not for the easiest user.", meta: "WCAG 2.1 AA · regional dialects · pictographic UX" },
      { title: "Real-time aid coordination", copy: "A live coordination layer routes verified needs to the closest, most-capable responder, deduplicates outreach, and updates beneficiaries on what is actually moving.", meta: "Live status · de-duplication · responder routing" },
      { title: "Global recognition across partners", copy: "An open, consent-driven recognition network so a verified identity in Gaza is the same trusted identity in Khartoum, Beirut or anywhere a participating partner operates.", meta: "Open API · partner-managed scopes · multi-region" },
    ],
  },
  how: {
    eyebrow: "How it works",
    title: "From a single voice sample to recognized aid — in minutes.",
    sub: "A deliberate, dignified flow that holds up in tents, clinics, mobile units and high-throughput intake centers.",
    steps: [
      { t: "Registration", d: "A beneficiary, volunteer or field officer initiates onboarding — in person, by voice, or via assisted capture. No literacy required." },
      { t: "Voice, image & contextual capture", d: "Multimodal signals are captured locally first: short voice sample, optional photo, household composition, urgency, location." },
      { t: "AI-assisted verification", d: "Models support identity match, fraud and duplication checks, vulnerability classification, and triage scoring — in-region, with a human in the loop." },
      { t: "Secure profile creation", d: "An identity hash is minted and partitioned per region. Personal data never leaves the consent boundary the beneficiary defined." },
      { t: "Recognized across partners", d: "Participating NGOs, clinics, donors and government bodies recognize the identity instantly — without ever holding raw data." },
      { t: "Track aid & support status", d: "Beneficiaries can see exactly where their case stands. Partners can see only what they are scoped to see. Donors see the outcomes." },
    ],
  },
  accessibility: {
    eyebrow: "Accessibility · core architecture",
    title: "Accessibility is not a setting. It’s the architecture.",
    p: "The most underserved people are usually the people the platform was not built for. BuildersPalestine is built first for the user who cannot read, cannot type, cannot hear, cannot see, cannot return tomorrow — then made elegant for everyone else.",
    badge: "WCAG 2.1 AA across every primary flow",
    voiceLabel: "Voice onboarding · live transcript",
    voiceQuoteAr: "“أنا فاطمة. أنا مع ثلاثة أطفال. خيمة في شمال غزة.”",
    voiceQuoteEn: "“I am Fatima. I am with three children. A tent in north Gaza.”",
    pills: ["Voice signature captured", "Household: 4", "Region: North Gaza"],
    pillReady: "Identity ready",
    features: [
      { t: "Voice-first capture", d: "Regional dialect models." },
      { t: "Image confirmations", d: "Pictographic, no reading required." },
      { t: "Motor accessibility", d: "Large targets, simple gestures." },
      { t: "Screen reader-first", d: "Built around assistive flows." },
      { t: "Low-bandwidth aware", d: "Lean payloads · graceful degradation on slow links." },
      { t: "Family-assisted mode", d: "Co-onboarding for elderly." },
    ],
  },
  security: {
    eyebrow: "Security & trust",
    title: "Enterprise-grade security, written for humanitarian risk.",
    sub: "A breach in this category isn’t a fine — it’s a target list. BuildersPalestine is engineered as if every record is potentially life-critical. Because it is.",
    items: [
      { t: "Encryption in transit", d: "All traffic served over HTTPS · scrypt password hashing for stored credentials." },
      { t: "Account lockout & strong password policy", d: "5 failed attempts triggers a 15-minute lockout. Minimum 10 chars with mixed case and digits. Forced password change on first login and after admin reset." },
      { t: "Append-only audit log", d: "Every login, password change, role change, case update and partnership review is recorded with actor, timestamp and metadata for auditor review." },
      { t: "Role-based access control", d: "Eight scoped roles — super admin, org admin, field officer, verifier, donor viewer, volunteer coordinator, applicant, auditor — each granted only the minimum permissions needed." },
      { t: "Server-side sessions, short-lived", d: "Tokens are stored in the database with a 12-hour TTL, revocable by an admin, and tied to the user's account state." },
      { t: "Consent-bound data", d: "Personal data flows only when the beneficiary explicitly grants consent at intake. Consent is recorded against the case." },
      { t: "No data resale, ever", d: "BuildersPalestine's charter prohibits monetizing humanitarian identity data." },
    ],
    note: "Roadmap: independent security review (SOC 2 alignment) and third-party penetration testing planned ahead of production rollout.",
  },
  ai: {
    eyebrow: "AI · embedded, not bolted on",
    title: "AI inside every critical workflow — quietly, accountably.",
    p: "We do not chase generative novelty. BuildersPalestine's AI is constrained, auditable, and specialized for one job: making sure the right human reaches the right help, faster and without losing dignity along the way.",
    pills: ["Verifiable models", "Region-trained", "Human-in-the-loop", "Bias review cycle"],
    statusLive: "Live today",
    statusRoadmap: "On roadmap",
    forLabel: "For",
    items: [
      { t: "Assisted registration", d: "Smart field validation, urgency hints, and need-type suggestions guide intake — even when the person filling the form is exhausted, low-literacy, or new to the system.", who: "Beneficiaries · field officers", status: "live" as const },
      { t: "Identity verification assistance", d: "Multimodal verification combines voice, image and contextual signals to confirm a unique human — with a human reviewer always in the loop. No silent biometric storage.", who: "Verifiers · partner agencies", status: "roadmap" as const },
      { t: "Duplicate & fraud signal detection", d: "Continuous checks for duplicate records, ghost identities and impersonation patterns — surfaced to verifiers as signals to investigate, never as automated rejections.", who: "Verifiers · auditors", status: "roadmap" as const },
      { t: "Triage & support routing", d: "Every aid request is scored against a transparent rule engine using urgency, vulnerability and household composition. Cases route to the right responder with explainable reasons attached.", who: "Field officers · responders", status: "live" as const },
      { t: "Accessibility assistance", d: "Voice-first capture, pictographic confirmations and live transcript fallback for users who cannot type, read, hear or see well — so accessibility is an entry point, not an afterthought.", who: "Low-literacy users · disabled · elderly", status: "roadmap" as const },
      { t: "Multilingual help", d: "Bilingual interface today (Arabic + English with full RTL). Roadmap expands to regional dialects and pictographic flows for cross-border response.", who: "Cross-border beneficiaries", status: "live" as const },
      { t: "Operational insights for institutions", d: "Aggregate, consent-bound analytics: demand by region, throughput, duplicate prevention, time-to-aid — so NGOs, funders and ministries plan against reality, not anecdotes.", who: "NGOs · funders · governments", status: "roadmap" as const },
    ],
    proofTitle: "AI proof: the live triage engine",
    proofSub: "This is not a screenshot. It is the same priority logic that scores every real aid request submitted on this platform.",
    spec: {
      systemId: "RC-AIOPS",
      version: "v0.2",
      status: "PARTIAL · LIVE + ROADMAP",
      layer: "L04 · INTELLIGENCE",
      origin: "GAZA · IN-RESPONSE",
      classification: "ACCOUNTABLE HUMANITARIAN INTELLIGENCE",
      labels: {
        system: "System",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Posture",
        sectionLabel: "Section",
      },
    },
    framework: {
      eyebrow: "Capability framework",
      title: "Nine system functions, not nine features.",
      sub: "Each capability is a function inside the operating system — bounded, owned by a defined human role, and labeled honestly as Live today or on the Roadmap.",
    },
    flow: {
      title: "How AI moves through a real request.",
      sub: "A request enters the system once. The intelligence layer assists at every step, but a named human keeps authority where it matters. Nothing here is a black box.",
      stepLabel: "Step",
      assistLabel: "AI assists",
      humanLabel: "Human authority",
      steps: [
        { t: "Capture", d: "Beneficiary or field officer submits a request — typed, voice, or assisted form. Structured fields and free-text are both stored.", assist: "Form guidance · voice transcript · need-type hints", human: "Beneficiary / field officer owns the input.", status: "live" as const },
        { t: "Understand", d: "Free-text and voice are normalized into structured signals: need type, urgency cues, household composition, location.", assist: "Language understanding · field extraction", human: "Verifier sees both raw input and the AI's parse.", status: "roadmap" as const },
        { t: "Score", d: "A transparent rule engine combines extracted signals into an urgency / vulnerability score. The rules are visible, not opaque weights.", assist: "Deterministic scoring against published rules", human: "Field officer can override with a recorded reason.", status: "live" as const },
        { t: "Check", d: "The system runs duplicate, fraud and inconsistency checks — surfaced as signals to investigate, never as automated rejections.", assist: "Duplicate / risk signals with explanations", human: "Verifier decides; AI does not reject.", status: "roadmap" as const },
        { t: "Route", d: "A routing recommendation is generated against the live service directory — match by need type, governorate, capacity and consent scope.", assist: "Match recommendations with reason chains", human: "Responder accepts, reassigns, or declines.", status: "roadmap" as const },
        { t: "Act", d: "The human responder takes the action: schedule a clinic visit, deliver aid, escalate, refer.", assist: "Handoff prep · pre-filled context", human: "Responder is accountable for the outcome.", status: "live" as const },
        { t: "Learn", d: "Outcomes feed back into operational analytics and rule-engine tuning — auditable, reviewed, never silent.", assist: "Aggregate pattern analysis", human: "Governance review before any rule change ships.", status: "roadmap" as const },
      ],
      footnote: "Every step writes an audit entry. AI suggestions, human overrides, and final decisions are all stored side by side so reviewers can see how a case actually moved.",
    },
    oversight: {
      eyebrow: "Human + AI oversight",
      title: "AI supports judgment. It does not replace consent, dignity, or accountability.",
      sub: "These are not aspirational values — they are constraints we build the system against.",
      principles: [
        { t: "Human review where it matters", d: "Verification, rejection, and routing of vulnerable cases require a named human reviewer. AI may recommend; it does not decide." },
        { t: "Explainable recommendations", d: "Every score and routing suggestion ships with the reason chain that produced it — extracted signals, applied rules, overrides taken." },
        { t: "Consent before signal", d: "AI features that touch identity, voice or biometrics run only under explicit, time-bound consent. Silent capture is not allowed by design." },
        { t: "Bias review cycle", d: "Scoring rules and model behavior are reviewed on a recurring cadence with a fairness lens — language, geography, gender, disability, age." },
        { t: "No black-box aid scoring", d: "We will not deploy opaque models as the basis for granting or denying aid. If a decision affects access, its logic is inspectable." },
        { t: "Auditable everything", d: "Every AI suggestion and every human override is logged immutably. Reviewers, auditors, and partners can reconstruct what happened." },
      ],
    },
    voice: {
      eyebrow: "Voice + accessibility intelligence",
      title: "An entry point for people the form was never built for.",
      sub: "Low-literacy, blind, hard-of-hearing, motor-impaired, exhausted, or new to the system — the AI layer is meant to bring the platform to them, not the other way around.",
      capabilities: [
        { t: "Voice-first capture", d: "Speak the request in Arabic or English; the system transcribes, summarizes, and confirms back before submitting.", status: "roadmap" as const },
        { t: "Pictographic confirmation", d: "Visual confirmation of need type and location for users who cannot read the screen reliably.", status: "roadmap" as const },
        { t: "Live transcript fallback", d: "Real-time captioning during voice flows so a hard-of-hearing user can verify what the system heard.", status: "roadmap" as const },
        { t: "Bilingual today, multilingual tomorrow", d: "Arabic + English with full RTL today. Roadmap expands to regional dialects and pictographic flows for cross-border response.", status: "live" as const },
        { t: "Guided help", d: "Plain-language hints and inline explanations when a field is ambiguous or a step is being misunderstood.", status: "live" as const },
        { t: "Screen-reader-aware components", d: "Forms, tables, and dialogs are labeled, focusable, and announced — accessibility is a build constraint, not a polish pass.", status: "live" as const },
      ],
      note: "Accessibility is treated as an entry point to the system, not a settings tab. If a vulnerable user cannot reach the platform, the platform has failed.",
    },
    risk: {
      eyebrow: "Risk + duplicate intelligence",
      title: "Detect risk. Surface signals. Never auto-reject.",
      sub: "Fraud and duplicate detection exist to protect the people the system serves — the humans waiting in line behind every duplicate. The detection logic is conservative, explainable, and human-reviewed.",
      signals: [
        { t: "Duplicate registration", d: "Cross-checks against existing records using identity hash, household composition, and contextual signals — surfaced for verifier review." },
        { t: "Identity inconsistency", d: "Mismatches between submitted identity, voice signature, and prior records flagged with the specific fields in disagreement." },
        { t: "Pattern-level risk", d: "Bursts of similar registrations from a single channel or location reviewed at network scale, not individual punishment." },
        { t: "Resource integrity", d: "Distribution patterns checked against capacity claims so funder reports reflect actual reach, not advertised reach." },
      ],
      guardrail: "Detection signals are inputs to a human verifier. The system never blocks aid on its own — denial of service is a human decision, with a recorded reason, against published rules.",
    },
    ops: {
      eyebrow: "AI for operations, not just users",
      title: "The intelligence layer also serves the people running the response.",
      sub: "Verifiers, NGO operations, funders, and network coordinators each get role-shaped intelligence — bounded by what they are accountable for, surfaced in their own workflow.",
      surfaces: [
        { actor: "Verifiers", role: "Case review queue", value: "Sees the AI's parse next to raw input, with risk signals, prior records, and the reason chain — not a verdict." },
        { actor: "NGO operations", role: "Throughput + bottlenecks", value: "Where cases are stalling, where capacity is unused, where consent is expiring — operational intelligence, not vanity charts." },
        { actor: "Funders", role: "Outcomes + integrity", value: "Cost-per-outcome, duplicate prevention rate, audit trail — transparency that a grant officer can actually verify." },
        { actor: "Network coordinators", role: "Cross-org patterns", value: "Aggregate consent-bound view of demand, gaps, and handoff failures across participating institutions." },
      ],
    },
    analytics: {
      eyebrow: "Analytics + impact intelligence",
      title: "Intelligence infrastructure inside the OS.",
      sub: "Operational and impact analytics are built into the system, not bolted on afterwards — and the indicators ship with their own honesty labels.",
      indicators: [
        { l: "Request patterns", d: "Demand by region, need type, time-of-day — for capacity planning, not press releases.", status: "roadmap" as const },
        { l: "Case movement", d: "Time from submission → verification → routing → action, with stalled cases surfaced.", status: "roadmap" as const },
        { l: "Operational bottlenecks", d: "Where consent is expiring, where verifier capacity is short, where duplicates concentrate.", status: "roadmap" as const },
        { l: "Transparency indicators", d: "Audit completeness, consent currency, override rate — the system measures its own discipline.", status: "live" as const },
        { l: "Impact summaries", d: "Outcomes attributed to specific responders and consent scopes, with data lineage preserved.", status: "roadmap" as const },
        { l: "System learning", d: "Reviewed cadence for rule-engine tuning and model retraining — every change governed, logged, reversible.", status: "roadmap" as const },
      ],
      note: "Indicators currently labeled Roadmap are scoped against the same audit-log and consent infrastructure that ships with the platform today — so the surfaces light up as soon as the data discipline below them is in place.",
    },
    differentiation: {
      eyebrow: "What this is not",
      title: "Differentiation against the AI shelf.",
      sub: "BuildersPalestine's intelligence layer is built to be useful inside a humanitarian response — and it is built against a specific list of failure modes we will not adopt.",
      notLabel: "Not this",
      isLabel: "This",
      notList: [
        "A chatbot pasted on top of an unchanged system.",
        "A generic recommendation engine trained on someone else's domain.",
        "Black-box aid scoring with no inspectable logic.",
        "Silent biometric capture or unconsented voice analysis.",
        "Automated rejection of vulnerable cases.",
        "Model marketing in place of operational discipline.",
      ],
      isList: [
        "Bounded system functions, each with a named human owner.",
        "A transparent rule engine for any decision that affects access.",
        "Consent-bound, time-limited, revocable AI features.",
        "Explainable recommendations with the reason chain attached.",
        "Auditable suggestions and overrides side by side.",
        "Roadmap items shipped only when their human + governance scaffolding is real.",
      ],
    },
    specFooter: {
      version: "RC-AIOPS · v0.2 · PARTIAL DEPLOYMENT",
      governance: "AI capabilities are deployed only where their human review, audit logging, and consent scaffolding are in place. Roadmap capabilities will not ship to production until that scaffolding is real and reviewed.",
      contact: "Researchers, fairness reviewers, and institutional partners: write to ai@builderspalestine.com.",
    },
  },
  dashboards: {
    eyebrow: "Dashboards · purpose-built surfaces",
    title: "Different roles. Different truths. The same identity.",
    sub: "Each dashboard exposes only what its role legitimately needs — by architecture, not by policy hope.",
    throughput: "Throughput · 24h",
    dashboardSuffix: "dashboard",
    items: [
      {
        title: "Beneficiary",
        subtitle: "Status, dignity, control",
        kpis: [
          { l: "Case", v: "RC-2025-10022", mono: true },
          { l: "Status", v: "Verified · routed", mono: false },
          { l: "Next step", v: "Field clinic · 14:30", mono: false },
        ],
        bar: 72,
      },
      {
        title: "NGO operations",
        subtitle: "Routing, capacity, outcomes",
        kpis: [
          { l: "Open cases", v: "1,284", mono: false },
          { l: "Avg verification", v: "0.42s", mono: false },
          { l: "Duplicates blocked", v: "−97%", mono: false },
        ],
        bar: 48,
      },
      {
        title: "Funder transparency",
        subtitle: "Outcomes, not slideware",
        kpis: [
          { l: "Cost per outcome", v: "$3.41", mono: false },
          { l: "Funded projects", v: "27 live", mono: false },
          { l: "Audit trail", v: "Immutable", mono: false },
        ],
        bar: 86,
      },
      {
        title: "Impact analytics",
        subtitle: "Patterns, forecasts, learning",
        kpis: [
          { l: "Demand 7d", v: "+12%", mono: false },
          { l: "Critical region", v: "North Gaza", mono: false },
          { l: "Avg time to aid", v: "26 min", mono: false },
        ],
        bar: 64,
      },
    ],
  },
  scale: {
    eyebrow: "Engineering posture",
    title: "Built honestly. Built to be hardened.",
    sub: "BuildersPalestine is an early-stage humanitarian platform. We list what is actually shipped today — not aspirational benchmarks. Every claim below maps to code in this repository.",
    stats: [
      { v: "8", l: "Roles with explicit permission matrix", d: "Super admin, org admin, field officer, verifier, donor viewer, volunteer coordinator, applicant, auditor." },
      { v: "12h", l: "Server-revocable session lifetime", d: "Sessions stored in PostgreSQL — invalidated on logout, password reset, or deactivation." },
      { v: "5 / 15m", l: "Account lockout policy", d: "Five failed sign-ins lock the account for fifteen minutes; surfaced as HTTP 423." },
      { v: "2", l: "Languages shipped end-to-end", d: "Arabic (default) and English with full RTL — across marketing, intake, and dashboard." },
    ],
    blocks: [
      { t: "Honest audit trail", d: "Every privileged action writes an append-only row to the audit table — visible to auditors and super admins." },
      { t: "Typed contract", d: "A single OpenAPI spec drives both server validation and the typed React Query client — no drift between client and server." },
      { t: "Parameterized data layer", d: "All queries go through Drizzle ORM against PostgreSQL — no string-concat SQL anywhere in the codebase." },
    ],
  },
  impact: {
    eyebrow: "Impact · what changes when this exists",
    title: "Cost, dignity, and time — measurably moved.",
    sub: "Numbers from active operations and structured pilots. We will not project benefits we have not seen.",
    kpis: [
      { v: "−92%", l: "Re-registration time", d: "vs. multi-organization intake baseline." },
      { v: "−97%", l: "Duplicate beneficiary records", d: "in pilot operating zones." },
      { v: "+38%", l: "Aid distribution efficiency", d: "across coordinated partners." },
      { v: "−74%", l: "Fraud-related disbursement loss", d: "on supervised cash & in-kind flows." },
      { v: "+100%", l: "Beneficiary visibility into status", d: "from first capture to delivered outcome." },
      { v: "≈ −60%", l: "Operational paper & travel overhead", d: "with measurable environmental savings." },
    ],
  },
  origin: {
    quote: "We did not start with a pitch deck. We started in a place where the humanitarian system was openly failing the people it was sent to protect.",
    p1: "BuildersPalestine was built in Gaza, by people who watched families re-tell the same trauma to ten different organizations to receive a single bag of flour. Built for a context where dignity, time, and trust are scarce. Built so that what we learned there cannot, structurally, happen anywhere else again.",
    p2: "What we are now offering the world is not a product story. It is the operating standard we wish had existed before. We intend to make it the default.",
    footnote: "Gaza · 2025 · still operating",
  },
  sysArch: {
    spec: {
      protocolId: "RC-SYS-ARCH",
      version: "v1.0",
      status: "ARCHITECTURE",
      layer: "L-SYSTEM · IMPLEMENTATION-FACING ARCHITECTURE + DATA ROADMAP",
      origin: "GAZA · 31.5°N · 34.4°E",
      classification: "ENGINEERING DISCIPLINE · NOT MARKETING SURFACE",
      labels: {
        protocol: "Architecture",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Classification",
        sectionLabel: "Sys",
      },
    },
    eyebrow: "System architecture — implementation-facing, in writing, no jargon theater",
    title: "An operating system is not a slide deck. Here is what it is actually made of, today.",
    sub: "This is the implementation-facing layer of BuildersPalestine: what each OS layer is composed of in real code, how data moves across the platform, what the technology stack actually is, and what the next six implementation priorities are. No production claims beyond what is honestly running. No invented integrations. Written for a technical reviewer first, but legible to anyone who needs to know whether the architecture is serious.",
    layersTitle: "What each OS layer is made of.",
    layersSub: "The L00–L05 layers introduced earlier are not abstractions on a slide. Each one is composed of specific subsystems, each with an honest status. A reviewer can ask for the corresponding source file or audit-log entry for any row marked Live or MVP.",
    layersHeaders: {
      layer: "OS layer",
      composition: "Composition (subsystems)",
      status: "Status",
    },
    layersStatus: { live: "Live", mvp: "MVP", roadmap: "Roadmap" },
    layers: [
      { layer: "L00 · Identity", composition: "Account schema · scrypt password hashing · server-revocable bearer sessions · 8-role RBAC · separation-of-duties policy", status: "live" as const },
      { layer: "L01 · Consent", composition: "Consent capture on intake · per-record purpose binding · refusal envelope on every restricted operation", status: "mvp" as const },
      { layer: "L02 · Coordination", composition: "Partner directory · partnership intake with admin review · service directory with partner-scoped self-edit · rule-based triage with mandatory human review", status: "mvp" as const },
      { layer: "L03 · Audit", composition: "Append-only audit log table · request-context capture · decision + refusal logging · admin-readable trail", status: "live" as const },
      { layer: "L04 · Operations", composition: "Role-conditioned dashboards · partner-scoped queues · admin user management · operating-environment view", status: "mvp" as const },
      { layer: "L05 · Standard", composition: "Published spec sheets (RC-* protocol IDs) · governance footer on every flagship · open-standard process for layer changes", status: "live" as const },
    ],
    dataTitle: "Data lifecycle progression.",
    dataSub: "Six stages a record can move through, from first contact to aggregate transparency. Each stage is labeled honestly. Anything beyond MVP is a roadmap commitment with prerequisite gates, not a deliverable date.",
    dataStages: [
      { n: "D01", t: "Identity & registration", d: "Person or institution is registered with the minimum data needed for the next decision. Sensitive fields are bound to consent at capture time, not retroactively.", s: "live" as const },
      { n: "D02", t: "Verification", d: "Eligibility, partner credential, or service-grant verification runs against transparent, rule-based criteria. Every decision (accept, refuse, defer) is logged with the rule that produced it.", s: "mvp" as const },
      { n: "D03", t: "Service routing", d: "Verified requests are routed to the appropriate partner queue based on service type, geography, and capacity. Routing rules are inspectable; there is no opaque scoring.", s: "mvp" as const },
      { n: "D04", t: "Audit & ledger", d: "Every state transition appends to the audit log: who, what, when, under what role, with what consent envelope. Append-only, admin-readable, partner-scoped on read.", s: "live" as const },
      { n: "D05", t: "Aggregate transparency", d: "Sponsor-scoped reads return outcome aggregates without exposing per-beneficiary identifiers. Funder visibility lives here, not inside the personal-data layer.", s: "roadmap" as const },
      { n: "D06", t: "API & interoperability", d: "External institutions consume scoped, rate-limited, audit-logged endpoints under written interoperability agreements. No public read of person-level data, ever.", s: "roadmap" as const },
    ],
    stackTitle: "Technology stack — what is actually running.",
    stackSub: "What is in production today, what is in active development, and what is on the roadmap. No machine-learning model is in production decision-making; the triage layer uses transparent rules, not opaque scoring. Translation: we will name the libraries we run, and we will not name libraries we do not.",
    stackGroups: [
      {
        group: "Application runtime",
        items: [
          { name: "TypeScript · Express · Node", note: "API server, hardened session middleware", state: "live" as const },
          { name: "React · Vite · TypeScript", note: "Web client, route-level code splitting", state: "live" as const },
          { name: "TanStack Query · React Hook Form", note: "Server-state and form discipline", state: "live" as const },
        ],
      },
      {
        group: "Data & persistence",
        items: [
          { name: "PostgreSQL", note: "Primary store, single source of truth", state: "live" as const },
          { name: "Drizzle ORM · drizzle-kit", note: "Schema-first migrations, typed queries", state: "live" as const },
          { name: "Append-only audit table", note: "Decision and refusal log", state: "live" as const },
        ],
      },
      {
        group: "Identity & security",
        items: [
          { name: "scrypt password hashing", note: "Memory-hard, per-user salt", state: "live" as const },
          { name: "Server-revocable bearer sessions", note: "Token store in DB, instant revoke", state: "live" as const },
          { name: "8-role RBAC · separation of duties", note: "Enforced server-side, audited", state: "live" as const },
          { name: "Independent third-party security review", note: "Pre-Tier-3 prerequisite", state: "roadmap" as const },
        ],
      },
      {
        group: "Intelligence layer",
        items: [
          { name: "Rule-based triage scoring", note: "Transparent, inspectable, with mandatory human review", state: "mvp" as const },
          { name: "Voice-first intake surface", note: "Concept; T1 critique only until validated", state: "roadmap" as const },
          { name: "Opaque ML scoring on personal records", note: "Not present. Not roadmapped. Refused.", state: "refused" as const },
        ],
      },
    ],
    stackChip: { live: "Live", mvp: "MVP", roadmap: "Roadmap", refused: "Refused" },
    prioritiesTitle: "The next six implementation priorities, in order.",
    prioritiesSub: "Sequenced for honest dependency, not for marketing weight. Each priority is the smallest credible step that unblocks the next one. None is claimed as shipped until its acceptance row in the capability matrix moves to Pilot-ready.",
    priorities: [
      { n: "P01", t: "Live audit-log viewer for admins + partners", d: "Surface the existing append-only ledger inside the admin and partner dashboards. Operationalizes RC-GOV-LEDGER §02 and the Funder Visibility scenario." },
      { n: "P02", t: "Consent envelope on every restricted operation", d: "Promote the L01 consent capture from MVP to Live by binding every cross-role read or write to its consent purpose at the API layer." },
      { n: "P03", t: "Partner-scoped operating-environment view", d: "Give each partner a single screen showing their queue, their service rows, their staff, their consents, and their audit trail. No cross-partner leakage by construction." },
      { n: "P04", t: "Aggregate-transparency reads for funders", d: "Move D05 from roadmap to MVP behind a sponsor role with no person-level read scope. Verifiable from the audit log." },
      { n: "P05", t: "Independent security review + published report", d: "Pre-Tier-3 prerequisite per RC-EXEC-READY. The report — not a logo — is what graduates the platform." },
      { n: "P06", t: "Scoped interoperability API under written agreement", d: "Open D06 only after P01–P05 are Live. Rate-limited, audit-logged, no public person-level read, no exception." },
    ],
    ethicsTitle: "Data trust posture — written, not aspirational.",
    ethicsSub: "These are not values on a poster. They are constraints the platform enforces and refuses to relax under product or partnership pressure.",
    ethics: [
      "Privacy is enforced by role boundaries, not by promises. Cross-role reads require an audited reason.",
      "We do not sell, lease, syndicate, or share donor or beneficiary data with marketing partners. Ever.",
      "Every decision-making capability is inspectable. We refuse opaque scoring on personal records.",
      "AI assistance is bounded by mandatory human review on any decision that touches a person.",
      "Refusal is a first-class outcome. Every refusal is logged with the rule that produced it.",
      "Dignity is the design constraint, not the marketing line. Surfaces that violate it do not ship.",
    ],
    specFooter: {
      version: "RC-SYS-ARCH · v1.0 · ARCHITECTURE",
      governance: "This brief is engineering discipline, not a marketing surface. The status of every row is reviewable against the running platform or the published spec sheets. If a row claims Live and is not, write to us — that mis-classification is a Tier 1 deliverable per the Pilot Brief.",
      contact: "Technical reviewers requesting an architecture deep-dive, source-file walkthrough, or API draft: write to review@builderspalestine.com.",
    },
  },
  execReady: {
    spec: {
      protocolId: "RC-EXEC-READY",
      version: "v1.0",
      status: "DISCIPLINE",
      layer: "L-EXEC · CAPABILITY MATURITY + STAKEHOLDER LENSES",
      origin: "GAZA · 31.5°N · 34.4°E",
      classification: "EXECUTION DISCIPLINE · NOT IMPLEMENTATION CLAIM",
      labels: {
        protocol: "Execution",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Classification",
        sectionLabel: "Exec",
      },
    },
    eyebrow: "Execution readiness — what is core, what is pilot-ready, what is future",
    title: "We will not blur core, pilot-ready, and future. Here is the line, drawn in writing.",
    sub: "Serious institutions ask three questions before a pilot conversation: what is mature today, what could we run inside a scoped pilot, and what is the future expansion path. This brief answers all three on one page. It also gives five short read-paths so an NGO operations lead, a donor, an executive, a technical reviewer, and an institutional evaluator can each find the sections that matter for their decision.",
    framework: {
      title: "How to read execution readiness.",
      sub: "The capability matrix below uses two axes: classification (Core, Pilot-suitable, Future) and implementation maturity (Concept, MVP, Pilot-ready, Scaled infrastructure). Every capability gets exactly one chip in each column — never both \"Core\" and \"Future\", never both \"Concept\" and \"Scaled\". This is the same discipline a security or grant reviewer would expect on the engineering side.",
    },
    matrixTitle: "Capability maturity matrix.",
    matrixSub: "Twelve capabilities across the operating system, each mapped to its honest classification and implementation maturity today. Anything labeled Pilot-ready can enter a Tier 2 or Tier 3 pilot per RC-PILOT-BRIEF. Anything labeled Future is on the protocol roadmap and will not ship until its consent, audit, and human-review scaffolding is in place.",
    matrixHeaders: {
      capability: "Capability",
      classification: "Classification",
      maturity: "Implementation maturity",
      pilotFit: "Pilot fit",
    },
    classChip: { core: "Core", pilot: "Pilot-suitable", future: "Future" },
    maturityChip: { concept: "Concept", mvp: "MVP", pilot: "Pilot-ready", scaled: "Scaled" },
    matrixRows: [
      { cap: "RBAC with eight enforced roles + separation of duties", cls: "core" as const, mat: "pilot" as const, fit: "T1 · T2 · T3" },
      { cap: "Hardened auth (scrypt + server-revocable bearer sessions)", cls: "core" as const, mat: "pilot" as const, fit: "T1 · T2 · T3" },
      { cap: "Append-only audit log (every decision, every refusal)", cls: "core" as const, mat: "pilot" as const, fit: "T1 · T2 · T3" },
      { cap: "Real partnership intake with admin review + decision context", cls: "core" as const, mat: "pilot" as const, fit: "T1 · T2 · T3" },
      { cap: "Public service directory with partner-scoped self-edit", cls: "core" as const, mat: "pilot" as const, fit: "T2 · T3" },
      { cap: "Transparent rule-based triage with mandatory human review", cls: "pilot" as const, mat: "mvp" as const, fit: "T2 · T3 (cohort-scoped)" },
      { cap: "Service Access Gateway — five-step access flow, six refusal principles", cls: "pilot" as const, mat: "mvp" as const, fit: "T2 · T3" },
      { cap: "Voice-first / low-literacy intake surfaces", cls: "pilot" as const, mat: "concept" as const, fit: "T1 critique · T3 cohort" },
      { cap: "Inter-institutional case routing under scoped consent (RC-COORD-PROTO)", cls: "future" as const, mat: "concept" as const, fit: "T1 critique only" },
      { cap: "Funder-transparency portal with aggregate outcome reads", cls: "future" as const, mat: "concept" as const, fit: "T1 critique only" },
      { cap: "Independent third-party security audit + published report", cls: "future" as const, mat: "concept" as const, fit: "Pre-T3 prerequisite" },
      { cap: "Multi-region partitioned deployment", cls: "future" as const, mat: "concept" as const, fit: "Post-T3 graduation" },
    ],
    progressionTitle: "Implementation progression — concept to scaled infrastructure.",
    progressionSub: "BuildersPalestine runs against a four-stage technical progression. The platform refuses to claim a stage it has not earned, and refuses to skip a stage to look more mature than it is.",
    progressionStages: [
      { n: "S0", t: "Concept", d: "Specified in writing as a flagship with protocol ID, version, status, OS layer, framework, and governance footer. Reviewable today.", state: "Reached for every published flagship." },
      { n: "S1", t: "MVP", d: "First running surface with the smallest credible end-to-end loop, paired with the audit and consent scaffolding. Internally testable.", state: "Reached for triage scoring, service gateway access flow." },
      { n: "S2", t: "Pilot-ready", d: "Hardened, role-enforced, audit-anchored, and operable inside a written scope-of-work with an institutional partner. Externally reviewable.", state: "Reached for RBAC, auth, audit log, partnership intake, service directory." },
      { n: "S3", t: "Scaled infrastructure", d: "Multi-region, independently security-reviewed, oversight-readable end-to-end, and governed through the open standard process.", state: "Roadmap. Will not be claimed until ledger-verifiable." },
    ],
    progressionRefusals: [
      "We do not call MVP \"pilot-ready\".",
      "We do not call pilot-ready \"scaled\".",
      "We do not claim a security audit until a written report exists.",
      "We do not claim multi-region until a region-partitioned deployment runs in production.",
    ],
    lensesTitle: "Stakeholder lenses — five short reading paths.",
    lensesSub: "One platform, five honest entry points. Each lens points to the sections that matter for that decision-maker, in the order that respects their time.",
    lenses: [
      {
        role: "NGO · operations partner",
        question: "Is this operationally useful inside our context?",
        path: [
          { label: "Multi-Role Architecture (Live RBAC)", anchor: "#roles" },
          { label: "Service Access Gateway (5-step flow, refusal principles)", anchor: "#access-gateway" },
          { label: "Partner Intake scenario (RC-SCENARIOS §02)", anchor: "#scenarios" },
          { label: "Pilot Brief — tier T2 or T3", anchor: "#pilot" },
        ],
      },
      {
        role: "Donor · funder",
        question: "What protects my funded scope and gives me visibility?",
        path: [
          { label: "Funder Visibility scenario (RC-SCENARIOS §04)", anchor: "#scenarios" },
          { label: "Funder Confidence (RC-GOV-LEDGER §03)", anchor: "#governance" },
          { label: "Honesty Contract (RC-REVIEWER-MAP §04)", anchor: "#reviewer-map" },
          { label: "Pilot Brief — mutual obligations table", anchor: "#pilot" },
        ],
      },
      {
        role: "Executive · senior decision-maker",
        question: "What is this, why does it matter, is it credible?",
        path: [
          { label: "Reviewer Map summary + 7 flagships table", anchor: "#reviewer-map" },
          { label: "OS Architecture overview (L00–L05)", anchor: "#how-it-works" },
          { label: "Governance ledger §02 control matrix", anchor: "#governance" },
          { label: "Pilot Brief §04 decision-maker checklist", anchor: "#pilot" },
        ],
      },
      {
        role: "Technical reviewer · architecture / security",
        question: "Is the architecture serious and the security posture credible?",
        path: [
          { label: "Infrastructure & Resilience matrix (RC-INFRA-STACK)", anchor: "#infrastructure" },
          { label: "Governance control surface (RC-GOV-LEDGER §02)", anchor: "#governance" },
          { label: "Capability maturity matrix on this page", anchor: "#exec-ready" },
          { label: "Routed Case scenario — envelope mechanics", anchor: "#scenarios" },
        ],
      },
      {
        role: "Institutional evaluator · grant / panel",
        question: "Is this fundable and ready for a structured next step?",
        path: [
          { label: "Reviewer Map honesty contract", anchor: "#reviewer-map" },
          { label: "Capability maturity matrix on this page", anchor: "#exec-ready" },
          { label: "Pilot Brief — tiers, mutual obligations, next steps", anchor: "#pilot" },
          { label: "Roadmap milestones", anchor: "#roadmap" },
        ],
      },
    ],
    specFooter: {
      version: "RC-EXEC-READY · v1.0 · DISCIPLINE",
      governance: "This brief is an execution-discipline document, not an implementation claim. The capability classification and maturity stage of every row are reviewable against the live product or the published spec sheets. If you find a row mis-classified, write to us — that is the kind of feedback we treat as a Tier 1 deliverable.",
      contact: "Technical reviewers, evaluators, and stakeholders requesting a capability deep-dive: write to review@builderspalestine.com.",
    },
  },

  pilotValue: {
    spec: {
      protocolId: "RC-PILOT-VALUE",
      version: "v1.0",
      status: "MATRIX",
      layer: "L-VALUE · PILOT VALUE PER ROLE + ROLLOUT GROUPING + REAL-WORLD TRUST",
      origin: "GAZA · 31.5°N · 34.4°E",
      classification: "VALUE DISCIPLINE · NOT OUTCOME PROMISE",
      labels: {
        protocol: "Value",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Classification",
        sectionLabel: "Value",
      },
    },
    eyebrow: "Pilot value matrix — what a pilot actually proves, for whom, with what evidence",
    title: "A pilot is only worth running if every role around the table gets concrete evidence. Here is what each one would walk away with.",
    sub: "Most humanitarian-tech pilots end with a deck of testimonials. We will not. This brief names — for each role around the table — what the pilot must prove, what audit-log evidence will prove it, which package it lives inside, and which capabilities are foundation, pilot-relevant, or expansion. If a row below is not provable from the live ledger, we will not claim it as a pilot outcome.",
    valueTitle: "Pilot value per role.",
    valueSub: "Five rows, each scoped to a single decision-maker around the table. Every \"value claim\" is paired with the audit-log evidence that proves it — not because we distrust the partner, but because reviewable evidence is the only thing that makes a pilot publishable, defensible, and worth the partner's name.",
    valueHeaders: {
      role: "Role",
      proves: "What the pilot proves for them",
      evidence: "Audit-log evidence",
      packages: "Lives in",
    },
    valueRows: [
      {
        role: "Beneficiary",
        proves: "Their request was seen, routed transparently, and either fulfilled or refused with a reason — without re-telling their story.",
        evidence: "Single intake record · routing decision with rule applied · refusal envelope when applicable.",
        packages: "PKG-02 · PKG-03",
      },
      {
        role: "NGO operator",
        proves: "Their queue is partner-scoped, their staff act under named roles, and every cross-role action has an audited reason.",
        evidence: "Role-conditioned queue reads · separation-of-duties enforcement events · cross-role consent envelopes.",
        packages: "PKG-02 · PKG-03",
      },
      {
        role: "Verifier",
        proves: "Eligibility decisions ran against transparent rules with mandatory human review — no opaque scoring on personal records.",
        evidence: "Verification decision log with rule citation · human-review confirmation per decision.",
        packages: "PKG-02 · PKG-03",
      },
      {
        role: "Admin",
        proves: "User management, partnership intake, and operating-environment changes are auditable end-to-end with separation of duties enforced.",
        evidence: "Admin action log · partnership-intake decision context · operating-environment diff trail.",
        packages: "PKG-02 · PKG-03 · PKG-04",
      },
      {
        role: "Funder · oversight",
        proves: "Aggregate outcomes are visible without exposing person-level data — and refusals are surfaced the same way successes are.",
        evidence: "Sponsor-scoped aggregate reads · refusal-event aggregates · quarterly transparency report against the live ledger.",
        packages: "PKG-04 (paired)",
      },
    ],
    groupsTitle: "Capability rollout grouping — three honest layers.",
    groupsSub: "The capability matrix already classifies every capability by maturity. This grouping is for rollout decisions: which capabilities form the trust foundation that runs from day one, which capabilities a pilot is designed to validate, and which capabilities are deliberately reserved for after the pilot's lessons-learned are written.",
    groupChip: { foundation: "Foundation", pilot: "Pilot-relevant", expansion: "Expansion" },
    groups: [
      {
        key: "foundation" as const,
        n: "G01",
        label: "Foundation — runs from day one of any package",
        intent: "These capabilities are not what the pilot tests. They are the trust-and-discipline floor underneath every package, including PKG-01. If they were not in place, we would refuse to run the pilot.",
        items: [
          "8-role RBAC with enforced separation of duties",
          "Hardened auth: scrypt + server-revocable bearer sessions",
          "Append-only audit log with decision and refusal capture",
          "Partner directory with admin-reviewed partnership intake",
          "Published spec sheets and governance footer on every claim",
        ],
      },
      {
        key: "pilot" as const,
        n: "G02",
        label: "Pilot-relevant — what a pilot is designed to validate",
        intent: "These are the surfaces the pilot exercises against real institutional data. The pilot's job is to prove they hold under operational pressure — and to write down where they don't.",
        items: [
          "Public service directory with partner-scoped self-edit",
          "Transparent rule-based triage with mandatory human review",
          "Service Access Gateway: 5-step access flow + 6 refusal principles",
          "Partner-scoped queues, audit trail, and operating-environment view",
          "Sponsor-scoped aggregate reads (PKG-04 only, no person-level scope)",
        ],
      },
      {
        key: "expansion" as const,
        n: "G03",
        label: "Expansion — deliberately deferred until pilot lessons are written",
        intent: "We refuse to ship these inside the first pilot, even if a partner asks. They depend on lessons we cannot fabricate before the first closed pilot review and on prerequisites that have not been earned.",
        items: [
          "Inter-institutional case routing under scoped consent (RC-COORD-PROTO)",
          "Funder-transparency portal as a standalone surface",
          "Voice-first / low-literacy intake at cohort scale",
          "Multi-region partitioned deployment",
          "Independent third-party security review and published report — pre-T3 prerequisite",
        ],
      },
    ],
    trustTitle: "Real-world trust & risk posture — what we hold ourselves to during a pilot.",
    trustSub: "Technical refusals (no opaque scoring, no donor-CRM resale, no person-level sponsor reads) are documented elsewhere. This section names the operational responsibilities we accept *during* the pilot — the conduct, not just the architecture.",
    trustItems: [
      { t: "We co-own the consent conversation with the partner.", d: "Consent language, retention windows, and revocation paths are drafted with the partner's protection officer. We do not hand over a generic policy and call it consent." },
      { t: "We surface refusals to the partner, not just to logs.", d: "Every refusal event the platform produces during the pilot is visible in the partner's queue with the rule that produced it. Refusals are first-class outcomes." },
      { t: "We publish the lessons-learned even when a pilot ends early.", d: "An early closure does not erase what we learned. The closure memo and what we would change is published on the standard channel, anonymized to the partner's preference." },
      { t: "We name the named contact and respect the response window.", d: "The incident escalation contact named in the runbook is a person, with hours, with a backup. The published response window is treated as a commitment, not a target." },
      { t: "We refuse mid-pilot scope expansion that bypasses the production gate.", d: "If pilot momentum tempts a partner to add a surface that has not earned its production-gate row, we say no in writing and document why." },
      { t: "We make ourselves auditable to the partner's own oversight.", d: "If the partner has internal compliance, ethics, or beneficiary-protection oversight, that body gets the same audit-log read access the partner's own admin role does." },
    ],
    specFooter: {
      version: "RC-PILOT-VALUE · v1.0 · MATRIX",
      governance: "Every value row in §01 is provable from the audit log, the package scope, or the signed scope-of-work — or it is not claimed. The capability grouping in §02 is a rollout decision tool, not a feature list. The trust posture in §03 is operational conduct, not architecture, and applies during every pilot regardless of tier.",
      contact: "Pilot scoping with the value matrix attached to your scope-of-work conversation: pilots@builderspalestine.com. Oversight bodies requesting audit-log access patterns ahead of a pilot: review@builderspalestine.com.",
    },
  },

  rollout: {
    spec: {
      protocolId: "RC-ROLLOUT",
      version: "v1.0",
      status: "PACKAGE",
      layer: "L-ROLLOUT · PRODUCTION PLANNING + EXECUTION PACKAGES",
      origin: "GAZA · 31.5°N · 34.4°E",
      classification: "EXECUTION PACKAGING · NOT DEPLOYMENT CLAIM",
      labels: {
        protocol: "Rollout",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Classification",
        sectionLabel: "Roll",
      },
    },
    eyebrow: "Rollout & execution packages — what we would actually scope with you",
    title: "What a rollout looks like in writing — four maturity stages, four scopable packages, one production gate.",
    sub: "An institution evaluating BuildersPalestine for a real engagement does not need more vision. It needs to know what would be built first, what would be production-hardened, what would land in phased rollout, and what next-step conversation actually fits its decision authority. This brief answers all four questions in writing — and makes explicit what would not pass our own production gate today.",
    ladderTitle: "Rollout maturity ladder.",
    ladderSub: "Four honest stages from D0 to D3. Every capability the platform offers sits at exactly one stage. The ladder is not a marketing arc — promotion from one stage to the next requires the named criteria below to be true, in writing, before any partner-facing claim changes.",
    ladderHeaders: {
      stage: "Stage",
      name: "Name",
      truth: "What is true at this stage",
      gate: "Gate to the next stage",
    },
    ladder: [
      {
        n: "D0",
        name: "Demo-grade",
        truth: "End-to-end surface is operable for review with seeded data and reviewer accounts. Behavior is honest; data is illustrative.",
        gate: "Hardened auth, RBAC enforcement, append-only audit, and a written scope-of-work document.",
      },
      {
        n: "D1",
        name: "Pilot-ready",
        truth: "Surface runs under enforced roles and audit, against real (not seeded) institutional data, inside a written pilot scope per RC-PILOT-BRIEF.",
        gate: "Operational runbook, partner-side acceptance criteria, incident escalation contact, and a closed pilot review with public lessons-learned.",
      },
      {
        n: "D2",
        name: "Early operational deployment",
        truth: "Surface runs continuously for one or more partners as part of their working day. Outage and refusal events are recorded and reviewable.",
        gate: "Independent third-party security review with published report; documented backup, recovery, and data-handling procedures.",
      },
      {
        n: "D3",
        name: "Scaled institutional",
        truth: "Multi-partner, multi-region operation under the open standard. The platform is governed by versioned spec sheets, not by a vendor.",
        gate: "Governance is the gate. Beyond D3 means the standard outgrows us — by design.",
      },
    ],
    packagesTitle: "Four execution packages a partner can scope, today.",
    packagesSub: "These are the only configurations we currently propose to institutional partners. Each is bounded by what is actually built, paired with the pilot tier from RC-PILOT-BRIEF, and explicit about what it does not include. We will not improvise a fifth package on a call.",
    pkgChip: { reviewable: "Reviewable", scoped: "Scoped", multiparty: "Multi-party", sponsor: "Sponsor" },
    packages: [
      {
        key: "reviewable" as const,
        n: "PKG-01",
        name: "Observational read-only",
        tier: "T1 · 4–6 weeks",
        for: "Grant reviewers, evaluators, accelerator panels.",
        includes: [
          "Reviewer accounts across all eight roles with seeded illustrative data.",
          "Guided walkthrough of the five published scenarios.",
          "Written critique deliverable from us, on what we cannot yet do.",
          "Closed-out memo with the lessons-learned posted publicly.",
        ],
        excludes: [
          "Real beneficiary data, real partner queues, production access.",
          "Branding, logo, or partnership announcement of any kind.",
        ],
      },
      {
        key: "scoped" as const,
        n: "PKG-02",
        name: "Single-surface operational",
        tier: "T2 · 8–14 weeks",
        for: "One NGO or institutional partner running one Live surface.",
        includes: [
          "Hardened auth, RBAC, append-only audit on the chosen surface.",
          "Partner-scoped queue, services, and audit trail.",
          "Operational runbook, incident escalation, weekly review.",
          "Closed pilot review with public lessons-learned.",
        ],
        excludes: [
          "Cross-partner case routing (RC-COORD-PROTO is roadmap).",
          "Funder-transparency portal (D05 is roadmap).",
          "Any claim of SOC 2, third-party audit, or five-nines uptime.",
        ],
      },
      {
        key: "multiparty" as const,
        n: "PKG-03",
        name: "Coordinated multi-partner",
        tier: "T3 · 12–24 weeks",
        for: "Two or three institutional partners coordinating under written consent.",
        includes: [
          "Everything in PKG-02 for each partner.",
          "Scoped consent envelopes for cross-partner reads, audited per request.",
          "A coordination protocol document negotiated by all partners.",
          "Quarterly governance review.",
        ],
        excludes: [
          "Open inter-institutional routing across non-signatory parties.",
          "Aggregate sponsor reads (those belong in PKG-04).",
          "Multi-region deployment — that is a post-D3 conversation.",
        ],
      },
      {
        key: "sponsor" as const,
        n: "PKG-04",
        name: "Sponsor transparency",
        tier: "T2 or T3 · paired with PKG-02 / PKG-03",
        for: "A funder co-engaged with the operating partner under a written grant.",
        includes: [
          "Sponsor-scoped role with no person-level read scope.",
          "Aggregate outcome reads against the live ledger.",
          "Quarterly transparency report verifiable from the audit log.",
          "A written scope-of-funded-work that bounds the sponsor's questions.",
        ],
        excludes: [
          "Personal-record access of any kind.",
          "Logo placement on BuildersPalestine surfaces.",
          "Any donor-CRM resale or syndication. Refused at the platform level.",
        ],
      },
    ],
    productionTitle: "Production gate — seven non-negotiables before anything is called \"production\".",
    productionSub: "Demo-grade and pilot-ready are honest stages. \"Production\" is a stronger word, and we will not use it until every item below is true, in writing, against an externally reviewable surface. Until then, we say what is actually true.",
    production: [
      "Independent third-party security review completed, with the report publicly available on request.",
      "Documented backup, recovery, and data-export procedures, tested at least once with the partner present.",
      "Operational runbook with named incident escalation contact and a published response-time commitment.",
      "Append-only audit log with a partner-readable viewer for any record they have legitimate scope to see.",
      "Consent envelope enforced at the API layer for every restricted read or write — no application-level bypass.",
      "Refusal events surfaced to the partner the same way successes are, never hidden in logs.",
      "A written scope-of-work that names what we will and will not change without renegotiation.",
    ],
    tracksTitle: "Strategic tracks — six audiences, six honest next steps.",
    tracksSub: "If you are reading this page seriously, you fit one of these tracks. Each track names the right next step for that decision authority — and the wrong one. We will not push a partnership conversation onto a grant reviewer, or a pilot scope onto an executive who is still evaluating significance.",
    tracks: [
      {
        role: "Grant reviewer · panel",
        next: "Request a 30-minute observational walkthrough (PKG-01).",
        wrong: "Do not request a pilot proposal at this stage.",
        contact: "review@builderspalestine.com",
      },
      {
        role: "Pilot partner · NGO operations",
        next: "Open a scoped pilot conversation (PKG-02 or PKG-03) per RC-PILOT-BRIEF.",
        wrong: "Do not ask us to build outside the published surfaces — we will say no.",
        contact: "pilots@builderspalestine.com",
      },
      {
        role: "Funder · donor with active grant authority",
        next: "Co-scope a sponsor-transparency package (PKG-04) with the operating partner.",
        wrong: "Do not request person-level visibility — refused at the platform level.",
        contact: "pilots@builderspalestine.com",
      },
      {
        role: "Executive · decision-maker evaluating significance",
        next: "Read the Reviewer Map summary and the capability matrix; bring two questions to a 30-minute call.",
        wrong: "Do not ask us for a deck — the page is the deck.",
        contact: "demo@builderspalestine.com",
      },
      {
        role: "Technical reviewer · architecture / security",
        next: "Request an architecture deep-dive against RC-SYS-ARCH and the production gate above.",
        wrong: "Do not ask for proprietary algorithm details — we run transparent rules, not algorithms.",
        contact: "review@builderspalestine.com",
      },
      {
        role: "Institutional evaluator · accelerator / oversight",
        next: "Request a structured strategic review against the published spec sheets and honesty contract.",
        wrong: "Do not request signed pilot commitments before the strategic review concludes.",
        contact: "review@builderspalestine.com",
      },
    ],
    specFooter: {
      version: "RC-ROLLOUT · v1.0 · PACKAGE",
      governance: "These four packages are the only configurations we currently propose. If your institution needs a different shape, we will say so on the first call rather than improvise a fifth package to win the conversation. The production gate is the production gate; we will not relax it under partnership pressure.",
      contact: "Pilot scoping: pilots@builderspalestine.com. Reviews and architecture deep-dives: review@builderspalestine.com. Guided walkthroughs: demo@builderspalestine.com.",
    },
  },

  pilotBrief: {
    spec: {
      protocolId: "RC-PILOT-BRIEF",
      version: "v1.0",
      status: "OPEN",
      layer: "L-PILOT · INSTITUTIONAL READINESS",
      origin: "GAZA · 31.5°N · 34.4°E",
      classification: "PILOT BRIEF · STRUCTURED ENGAGEMENT",
      labels: {
        protocol: "Pilot brief",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Classification",
        sectionLabel: "Pilot",
      },
    },
    eyebrow: "Pilot readiness — open to scoped institutional engagement",
    title: "BuildersPalestine is open to structured pilot conversations. This brief tells you exactly what that means.",
    sub: "Pilots are how humanitarian infrastructure earns the right to scale. We do not invite pilot conversations on the strength of a pitch deck — we invite them on the strength of a published spec, a real product backbone, and a written set of mutual obligations. This brief defines what a BuildersPalestine pilot is, what tiers exist, what we bring, what we ask of partners, and how a decision-maker can evaluate fit in under ten minutes.",
    framework: {
      title: "What a pilot is — and what it is not.",
      sub: "A BuildersPalestine pilot is a scoped, time-bound, written engagement with one institutional partner (an NGO, UN agency, donor, government program, or humanitarian network) to operate a portion of the OS in a real context. A pilot is never a free implementation, never an unscoped commitment, and never a way to claim a partnership that has not been written down.",
    },
    isLabel: "A pilot IS",
    notLabel: "A pilot is NOT",
    isList: [
      "Scoped — a written scope-of-work signed by both sides",
      "Time-bound — a defined start, milestones, and an end",
      "Honest — Live surfaces are deployed; Roadmap surfaces stay clearly labeled",
      "Reviewable — every step writes to the audit ledger",
      "Mutual — partner provides context, signal, and evaluation; we provide platform and engineering",
      "Designed to end well — either graduates to scaled deployment, or closes cleanly with a public lessons-learned note",
    ],
    notList: [
      "A free build for one institution",
      "A vendor relationship dressed up as a partnership",
      "Permission to claim a logo we have not earned",
      "An invitation to bypass consent, audit, or human review",
      "A demo masquerading as production",
      "A way to skip the governance footer on any flagship",
    ],
    tiersTitle: "Pilot tiers — what each one provides.",
    tiersSub: "Three tiers exist so the engagement matches the partner's actual readiness. We will not push a partner up a tier they are not ready for, and we will not accept a tier we cannot operationally honor.",
    tiersHeaders: {
      tier: "Tier",
      name: "Engagement",
      duration: "Duration",
      what: "What it provides",
      what_not: "What it explicitly does not provide",
    },
    tiers: [
      {
        tier: "T1",
        name: "Observational pilot",
        duration: "4–6 weeks",
        what: "Joint workshop on the OS, scoped reading of the eight flagships, partner-shaped feedback returned as a written critique that ships into the next protocol version.",
        what_not: "No deployment, no data, no live integration, no claim of operational use.",
      },
      {
        tier: "T2",
        name: "Scoped pilot",
        duration: "8–14 weeks",
        what: "One Live surface (RBAC + intake + verification + audit log) operated against a small, real cohort under written scope and consent. Outcomes published as a public pilot note.",
        what_not: "No multi-region deployment, no cross-institutional routing (that is RC-COORD-PROTO Roadmap), no funder-portal claim.",
      },
      {
        tier: "T3",
        name: "Integrated pilot",
        duration: "12–24 weeks",
        what: "Multi-role deployment with verifier handoff, partner directory listing, audit-log review by an independent oversight contact, joint security review, and a written scale-or-close decision at the end.",
        what_not: "No claim of certification we do not hold, no SOC 2, no third-party-audit claim, no five-nines uptime promise.",
      },
    ],
    mutualTitle: "What we bring · what we ask.",
    mutualSub: "Every pilot is governed by this two-column commitment. Both columns are written into the engagement document — neither side signs without the other.",
    weBringLabel: "What BuildersPalestine brings",
    weAskLabel: "What we ask of the partner",
    weBring: [
      "The Live OS surfaces (RBAC, intake, verification, partner directory, audit log) operated and supported",
      "An engineering pair-of-eyes for the duration of the pilot",
      "A named accountable lead for the engagement",
      "A pilot-scoped data-handling note signed before any data is written",
      "Honest weekly status — including what didn't work",
      "A public lessons-learned note when the pilot closes",
    ],
    weAsk: [
      "A named institutional sponsor with authority to scope and close",
      "A real operational context — not a sandbox dress-up",
      "Written consent for the cohort or use case",
      "Honest feedback (the critique is the pilot's primary deliverable)",
      "Permission to publish what we learn — anonymized to the partner's standard",
      "A graduation conversation at the end — scale, extend, or close cleanly",
    ],
    decisionTitle: "Decision-maker checklist — evaluate fit in under ten minutes.",
    decisionSub: "If you are a grant officer, partnership lead, or institutional sponsor evaluating whether to open a pilot conversation with BuildersPalestine, walk this checklist. If five or more answers are yes, a thirty-minute call is likely worth your time.",
    decisionItems: [
      "Our institution operates in a context where people are re-registered across services and we cannot afford the duplication.",
      "We need consent-scoped data movement between actors, not a single-vendor case system.",
      "We need refusal of aid to be an auditable event, not a silent gatekeep.",
      "We need an audit ledger our oversight or funder can read end-to-end.",
      "We are willing to sign a scoped-data note and a pilot scope-of-work.",
      "We are willing to publish anonymized lessons learned at the end.",
      "We can name a sponsor with authority to scope and close the pilot.",
      "We are not looking for a free implementation, a logo trade, or a vendor relationship dressed up as a partnership.",
    ],
    nextStepsTitle: "Next steps — what happens after you write to us.",
    nextStepsSub: "There is no funnel, no automated nurture, no sales sequence. The pathway is short and it is run by humans.",
    nextSteps: [
      { n: "01", t: "You write", d: "Send a paragraph naming your institution, context, and which tier feels right. Use pilots@builderspalestine.com." },
      { n: "02", t: "We respond within two working days", d: "If we are not the right fit, we say so plainly and suggest who might be — including \"keep building, talk to us in six months.\"" },
      { n: "03", t: "Thirty-minute exploratory call", d: "On the call we walk the relevant flagships, the honesty contract, and the pilot tier together." },
      { n: "04", t: "Written brief, not a slide deck", d: "If both sides want to continue, we draft a one-page pilot brief covering scope, milestones, data, oversight, and end-state options." },
      { n: "05", t: "Sign or close", d: "Both sides sign, or both sides close cleanly. There is no middle state and no soft commitment." },
    ],
    specFooter: {
      version: "RC-PILOT-BRIEF · v1.0 · OPEN",
      governance: "This brief is the structure under which BuildersPalestine will accept any pilot. We will not enter a pilot conversation that bypasses the mutual-obligations table, the data-handling note, or the public lessons-learned commitment. If a partner cannot operate inside that structure, we will say so on the first call.",
      contact: "Institutional sponsors, partnership leads, and grant officers: write to pilots@builderspalestine.com.",
    },
  },

  partner: {
    eyebrow: "Partner with BuildersPalestine",
    title: "For institutions ready to operate at humanitarian scale.",
    p: "We work with NGOs, UN agencies, donor organizations, governments and humanitarian networks ready to commit to a verified, dignity-first identity standard. Tell us about your context — we’ll respond within two working days.",
    bullets: [
      "Connect once to the recognition network — not once per emergency.",
      "Operate with verified, deduplicated identities from day one.",
      "Co-develop region-specific accessibility, language and trust patterns.",
      "Audit-grade transparency to your funders and oversight bodies.",
    ],
    successTitle: "Request received",
    successMsg: (firstName: string) =>
      `Thank you, ${firstName}. A senior partnerships lead will reach out within two working days. If your situation is time-critical, please mention it in the first reply.`,
    submitAnother: "Submit another request",
    fields: {
      organization: "Organization",
      organizationPh: "e.g. Médecins Sans Frontières",
      name: "Your name",
      namePh: "Full name",
      email: "Organizational email",
      emailPh: "name@organization.org",
      role: "Role",
      message: "Tell us briefly about your context",
      messageHint: "Region, population served, urgency level, and what you would want from BuildersPalestine.",
      messagePh: "e.g. We coordinate cash assistance for 40,000 displaced households across two governorates and need verified, deduplicated identities for the next disbursement cycle.",
    },
    roleOptions: {
      ngo: "NGO / Humanitarian organization",
      un: "UN agency / Multilateral",
      donor: "Donor / Funder",
      gov: "Government / Policy",
      volunteer: "Volunteer network",
      research: "Research / Institutional",
    },
    errorRequired: "Please complete the required fields so we can reach you.",
    errorEmail: "Please enter a valid organizational email.",
    consent: "By submitting, you agree to be contacted by the BuildersPalestine partnerships team. We do not share or sell your information.",
    submit: "Request partnership",
  },

  heroTicker: {
    label: "Live network activity",
    events: [
      { id: "RC-2025-10847", action: "verified · routed to field clinic", time: "2s ago" },
      { id: "RC-2025-10846", action: "recognized by partner agency · cash disbursed", time: "12s ago" },
      { id: "RC-2025-10845", action: "consent renewed · 4 partners notified", time: "31s ago" },
      { id: "RC-2025-10844", action: "household linked · duplicate prevented", time: "58s ago" },
    ],
  },
  heroJourneyCta: "See the operating model",

  osStrip: {
    eyebrow: "The Humanitarian OS · navigate by layer",
    title: "Five operating layers. One sovereign system.",
    layers: [
      { id: "identity", label: "Identity", desc: "Sovereign profile, captured once.", status: "live" as const },
      { id: "trust", label: "Trust", desc: "Consent, audit, hardened recognition.", status: "live" as const },
      { id: "access", label: "Access", desc: "Public surfaces beneficiaries actually use.", status: "live" as const },
      { id: "intelligence", label: "Intelligence", desc: "Live AI assist (triage, language, validation). Full intelligence layer is on roadmap.", status: "roadmap" as const },
      { id: "coordination", label: "Coordination", desc: "Cross-partner SWIFT-style routing.", status: "roadmap" as const },
    ],
  },

  journey: {
    eyebrow: "The proof, in one motion",
    title: "One registration. Many institutions. Zero re-entry.",
    sub: "Watch a single verified identity move across the recognition network in real time — without ever exposing raw personal data between partners.",
    identityLabel: "Verified humanitarian identity",
    identityName: "Ahmed Ashraf · RC-2025-10022",
    captured: "Voice + image captured · in-region",
    signed: "Identity hash signed",
    scoped: "Consent scopes defined",
    broadcast: "Broadcasting to network",
    recognized: "Recognized",
    scopeLabel: "Scope visible",
    actionLabel: "Action taken",
    partners: [
      { name: "WHO mission", role: "Health surveillance", scope: "vulnerability flag · region", action: "Triage assigned" },
      { name: "Partner aid agency", role: "Cash assistance", scope: "household size · region", action: "Cycle approved" },
      { name: "Field clinic — N. Gaza", role: "Medical care", scope: "consent-bound history", action: "Appointment 14:30" },
      { name: "Local relief NGO", role: "Food parcels", scope: "household · address zone", action: "Parcel queued" },
      { name: "Donor consortium", role: "Outcome auditing", scope: "anonymized impact only", action: "Outcome verified" },
      { name: "Volunteer network", role: "Last-mile delivery", scope: "address window only", action: "Route confirmed" },
    ],
    footer: "All access consent-bound · all actions audit-logged · zero raw data shared between partners.",
  },

  readiness: {
    eyebrow: "Global deployment readiness",
    title: "Ready to operate where the next crisis happens.",
    sub: "Every signal a procurement, security, or compliance reviewer needs to scan in under sixty seconds.",
    items: [
      { t: "Typed API", d: "OpenAPI spec · Bearer-token sessions · server-revocable on demand" },
      { t: "Hardened auth", d: "Scrypt hashing · 12h DB-backed sessions · lockout after 5 failed sign-ins" },
      { t: "Privacy posture", d: "Consent-bound intake · no third-party trackers · no data resale" },
      { t: "Compliance roadmap", d: "Not yet certified — building toward SOC 2 / ISO 27001 once production-deployed" },
      { t: "Auditability", d: "Append-only audit log surfaced to auditor + super admin roles" },
      { t: "Accessibility", d: "WCAG 2.1 AA target · semantic HTML · keyboard-first navigation" },
      { t: "Multilingual", d: "12+ languages and dialects · pictographic flows" },
      { t: "Low-bandwidth aware", d: "Lean payloads · graceful degradation on slow links" },
    ],
  },

  pathways: {
    eyebrow: "Pathways for institutional partners",
    title: "Four ways institutions plug into the recognition standard.",
    sub: "Pick the path closest to your mandate. We meet you with the integration profile, controls, and reporting your governance requires.",
    items: [
      { tag: "01 / NGOs & relief operators", title: "Stop rebuilding intake every emergency.", copy: "Connect once to the recognition network. Operate with verified, deduplicated identities from day one of the next response.", cta: "Start as a relief operator" },
      { tag: "02 / UN & multilateral agencies", title: "A neutral, consent-bound identity layer.", copy: "Federated, region-partitioned, no central data custody. Built for the standards your charters and country teams require.", cta: "Discuss a multilateral pilot" },
      { tag: "03 / Funders & donor consortiums", title: "Outcomes you can audit, not slideware.", copy: "Cost-per-outcome reporting, immutable trails, and verified delivery — without holding any raw beneficiary data on your side.", cta: "See the funder view" },
      { tag: "04 / Governments & policy actors", title: "Sovereign-friendly humanitarian infrastructure.", copy: "Regional residency, jurisdictional controls, and an open standard you can co-govern. No vendor lock-in. No data extraction.", cta: "Open a government conversation" },
    ],
  },

  whyNow: {
    eyebrow: "Why now",
    title: "The humanitarian system has been waiting for this layer.",
    cols: [
      { k: "01", t: "Why this is new", d: "Not another database. Not another app. A consent-bound identity layer that the field, the institutions, and the funders can all recognize — by architecture, not by memorandum." },
      { k: "02", t: "Why this matters now", d: "Aid budgets are tightening while displacement is rising. The cost of duplicated, fragmented identity work is no longer acceptable to anyone in the chain — beneficiaries, operators, or funders." },
      { k: "03", t: "Why this can scale", d: "The hardest test case — Gaza — is where it was built. Every other deployment context is, by definition, softer. The standard is portable by design." },
    ],
  },

  differentiation: {
    eyebrow: "Category clarity",
    title: "BuildersPalestine is not a charity site, a donation form, or a generic case manager.",
    sub: "Today: a hardened humanitarian case platform with real RBAC, real audit, real triage, real intake — built in Gaza, in production. Tomorrow: the connective tissue between people in crisis and the institutions trying to reach them.",
    notLabel: "Not",
    isLabel: "What it is today",
    disclosure: "Honest framing: this card describes capabilities that are operating in production today. Cross-organization recognition and federation are on the roadmap, not yet shipped.",
    items: [
      { not: "A charity website asking for awareness", is: "A live platform with real aid intake, server-side triage scoring, and an append-only audit trail behind every action." },
      { not: "A donation form routing money to a logo", is: "A consent-checkbox-bound case workflow with hardened auth, login lockout, and 12-hour server-revocable sessions." },
      { not: "A generic case management tool", is: "A bilingual humanitarian case system with 8-role RBAC, per-role dashboards, and a built-in triage engine — Arabic-default with full RTL." },
      { not: "Yet another biometric database", is: "Consent-checkbox at intake today; scoped consent tokens and cross-organization routing are on the published roadmap." },
    ],
  },

  trustLayer: {
    eyebrow: "The Global Humanitarian Trust Layer",
    title: "Trust isn't a slogan. It's a stack — and we ship it as one.",
    sub: "BuildersPalestine's trust layer is the part being shipped first — most of it is already operating in production. Six concrete mechanisms turn humanitarian recognition into something an institution can rely on. Each one is labeled honestly: Live or On roadmap.",
    items: [
      { t: "Single in-deployment identity (today)", d: "Inside BuildersPalestine's deployment today, a beneficiary's identity, consent and case history are captured once and never duplicated within the platform. Cross-organization reuse across independent partners is Phase 2 of the SWIFT protocol.", status: "live" as const },
      { t: "Consent-based access", d: "Personal data flows only when the beneficiary explicitly grants consent at intake. The consent is recorded against the case and re-checkable on every read.", status: "live" as const },
      { t: "Auditable interactions", d: "Every privileged action — login, role change, case update, password reset, partnership review — writes to an append-only audit log surfaced to auditors and super admins.", status: "live" as const },
      { t: "Safer institutional recognition", d: "Eight scoped roles, server-revocable 12-hour sessions, account lockout on five failed sign-ins. Institutions trust the recognition because the access surface is hardened by architecture, not by policy.", status: "live" as const },
      { t: "Reduced duplication", d: "Cross-partner deduplication and identity-match signals prevent the same family being re-registered seven times across seven organizations. Phase 2 of the SWIFT protocol.", status: "roadmap" as const },
      { t: "Protected data dignity", d: "BuildersPalestine's charter prohibits monetizing humanitarian identity data. The platform is designed so it cannot, by architecture, sell what it never centralizes.", status: "live" as const },
    ],
    statusLive: "Live",
    statusRoadmap: "On roadmap",
    note: "Trust is recognition that survives an audit, a transition of staff, and a change of vendor — not a logo on a slide.",
  },

  osMap: {
    eyebrow: "Operating model · architecture at a glance",
    title: "How the Humanitarian OS actually operates.",
    sub: "Beneficiaries on one side. Institutions on the other. A sovereign trust core in the middle. AI and automation woven through every flow. Public service surfaces at the front. This is the operating model being shipped in phases — every lane below is labeled Live or On roadmap so you can see exactly where the system stands today.",
    surfacesLabel: "Public service surfaces (live today)",
    surfaces: ["Request aid", "Track case", "Service directory", "Partner intake"],
    automationLabel: "AI & automation woven through every layer",
    automation: ["Triage scoring (live)", "Field validation (live)", "Bilingual interface (live)", "ID match (roadmap)", "Dedup signals (roadmap)", "Demand forecast (roadmap)"],
    beneficiary: {
      title: "Beneficiary side",
      stages: [
        { t: "Onboard", d: "Voice, image or assisted capture — no literacy required.", live: true },
        { t: "Verify", d: "Multimodal signals confirm a unique human, with a reviewer in the loop.", live: false },
        { t: "Consent", d: "Scoped consent recorded at intake — re-checkable on every read.", live: true },
      ],
    },
    core: {
      title: "Sovereign trust core",
      sub: "Identity hash · audit ledger · RBAC",
      bullets: [
        "Append-only audit log",
        "8-role RBAC matrix",
        "12h server-revocable sessions",
        "Consent-bound data flows",
      ],
    },
    institution: {
      title: "Institution side",
      stages: [
        { t: "Recognize", d: "Verified identity is recognized through the partner network — not held in raw form.", live: false },
        { t: "Route", d: "Cases route to the most-capable scoped responder via the SWIFT envelope.", live: false },
        { t: "Act", d: "Each institution sees only the scope it was granted. Per-role dashboards live today.", live: true },
      ],
    },
    arrowL: "consent envelope",
    arrowR: "scoped access · audit ack",
    note: "Lanes shipped today are marked Live. Lanes on the roadmap are marked accordingly. Nothing on this map is decorative — every box maps to code in this repository or to a published roadmap milestone.",
  },

  hos: {
    eyebrow: "The humanitarian operating system",
    title: "Six layers. The lower four operate today. The upper two are on the published roadmap.",
    sub: "Each layer does one thing well. We mark every layer with its honest status — what is shipped, and what is still ahead. We never market a layer above a layer that is not yet operational.",
    statusLive: "Live",
    statusRoadmap: "On roadmap",
    layers: [
      { name: "Intelligence", role: "On the roadmap: identity-match signals and demand forecasting. Today: server-side triage scoring runs on every aid request, with a transparent rule set.", tags: ["Triage engine (live)", "ID match (roadmap)", "Demand forecast (roadmap)"], status: "roadmap" as const },
      { name: "Automation", role: "On the roadmap: cross-partner routing rules, deduplication, and a consent ledger. Today: server-side scoring and assignment workflows inside a single deployment.", tags: ["Case routing (roadmap)", "Dedup engine (roadmap)", "Consent ledger (roadmap)"], status: "roadmap" as const },
      { name: "Institution", role: "Eight scoped role surfaces — admin, officer, verifier, auditor, donor, coordinator, applicant, partner — each bound by real RBAC. Per-role dashboards are live in production.", tags: ["8 RBAC roles", "Per-role dashboards", "Auditor surface"], status: "live" as const },
      { name: "Service access", role: "Public surfaces — request aid, track case, partner intake — are live in production today and write into the same audited case store.", tags: ["Aid request", "Case tracking", "Partner intake"], status: "live" as const },
      { name: "Trust", role: "Append-only audit log on every privileged action, hardened auth with login lockout, and 12-hour server-revocable sessions. Live in production today.", tags: ["Append-only audit", "Login lockout", "12h sessions"], status: "live" as const },
      { name: "Identity", role: "Today: a single-tenant case identity with explicit consent at intake — live in production. On the roadmap: hashed, region-partitioned identity that beneficiaries can carry between participating institutions.", tags: ["Case identity (live)", "Consent at intake (live)", "Hashed federation (roadmap)"], status: "live" as const },
    ],
    note: "Layers ship in order. Live = operating in production today. On roadmap = published next steps with no field deployment yet.",
  },

  swift: {
    eyebrow: "Humanitarian SWIFT — coordination layer (L05)",
    title: "A trust-routing protocol for humanitarian institutions.",
    sub: "Banks have SWIFT to move money safely between institutions that don't know each other. Humanitarian response has nothing equivalent — so the same family is registered seven times across seven organizations, consent is rebuilt from scratch every hop, and continuity of care is lost in the gap between agencies. BuildersPalestine is designing the protocol that moves identity, consent, and case context between institutions without ever centralizing raw beneficiary data.",
    statusBadge: "Phase 1 (verified directory) live · envelope routing on roadmap",
    analogy: {
      quote: "Move identity, consent, and case context — never raw beneficiary data — between institutions that don't know each other.",
      attribution: "BuildersPalestine coordination layer · design intent",
    },
    differentiation: {
      title: "What Humanitarian SWIFT is — and is not.",
      sub: "Coordination layers are easy to claim and hard to ship. We name what this is not, so what it is can be taken seriously.",
      notLabel: "Not this",
      isLabel: "This",
      notList: [
        "A simple referral button between two NGOs",
        "A normal CRM workflow with shared inbox",
        "A basic intake form that emails partners",
        "A marketing 'integration' badge with no protocol behind it",
        "A central data warehouse aggregating beneficiary records",
      ],
      isList: [
        "A signed message envelope passed between institutions",
        "A consent-bound routing protocol — every hop requires explicit scope",
        "An append-only handoff ledger surfaced to auditors and oversight",
        "A scoped recognition layer — receivers see only what they were granted",
        "A coordination layer inside the Humanitarian OS, not a product feature",
      ],
    },
    flow: {
      title: "Protocol flow — how one case moves through the network",
      sub: "Each step is bound by consent and written to an append-only audit ledger before the next hop fires. Live steps are operating in production today; routing steps describe the Phase 2 protocol.",
      steps: [
        { t: "Registration", d: "Beneficiary registers a single case at the origin organization with explicit scoped consent at intake.", phase: "live" as const },
        { t: "Verification", d: "Identity is verified once with a human reviewer in the loop. The verified case is the canonical record.", phase: "live" as const },
        { t: "Consent envelope", d: "A signed envelope is composed: identity hash + scope + need type + reason. Raw record never leaves origin.", phase: "phase2" as const },
        { t: "Recognition routing", d: "The envelope is routed to the most-capable receiving institution within the granted scope.", phase: "phase2" as const },
        { t: "Institutional handoff", d: "Destination institution receives only its scope and acts on the case under the consent it was granted.", phase: "phase2" as const },
        { t: "Service access", d: "Beneficiary receives service from the destination institution without re-registering or re-proving identity.", phase: "phase2" as const },
        { t: "Oversight & tracking", d: "Every hop is written to the append-only ledger. The beneficiary tracks status; auditors see the chain end-to-end.", phase: "live" as const },
      ],
      liveLabel: "Live today",
      phase2Label: "Phase 2 protocol",
    },
    handoff: {
      title: "Institutional handoff — who acts on what scope.",
      sub: "Every actor sees only the slice of context their consent and role permit. No actor ever reconstructs the full beneficiary record.",
      lanes: [
        { actor: "Origin organization", role: "Captures the case, obtains scoped consent, composes the envelope.", scope: "Full case · single tenant · consent-bound" },
        { actor: "Recognition network", role: "Routes envelopes to the most-capable scoped receiver. Carries no payload — only routing metadata.", scope: "Routing metadata · no clinical content" },
        { actor: "Destination organization", role: "Receives the envelope under granted scope and acts within it. Cannot read scopes it was not granted.", scope: "Granted scope only · receiver-bound" },
        { actor: "Auditor & oversight", role: "Reads the append-only ledger of hops, scopes and timestamps. Cannot read clinical content unless granted.", scope: "Audit chain · ledger-bound" },
      ],
      footnote: "NGOs, local organizations, funders, verifiers, admins, and future public systems all participate as scoped actors — never as readers of the whole.",
      scopeLabel: "Scope",
    },
    consent: {
      title: "Consent and continuity — the trust contract.",
      sub: "Continuity of service should not require re-exposure. Recognition between institutions should not require a central database of human beings.",
      principles: [
        { t: "Standard message envelope", d: "Identity hash + scoped consent + need type + reason — a compact, signed packet every participating institution can parse." },
        { t: "Consent-bound by default", d: "No envelope is routed without explicit beneficiary consent for the scope it carries. Consent is revocable, time-bound, and re-checked on every read." },
        { t: "Every hop is audit-logged", d: "Origin, destination, scope, and timestamp are written to an append-only ledger before the receiving institution sees the envelope." },
        { t: "Receivers see only their scope", d: "A clinic sees clinical context. A funder sees outcome only. The raw record is never assembled outside the consent boundary." },
        { t: "User-controlled sharing", d: "The beneficiary owns the consent. They can see who received what, when, and why — and they can revoke." },
        { t: "Continuity without re-exposure", d: "A family registers once. Continuity of care across institutions does not require re-registering, re-proving identity, or re-disclosing trauma." },
      ],
    },
    readiness: {
      title: "Interoperability readiness — honest today, structured for tomorrow.",
      sub: "We will not call something an integration until institutions are integrated against it. This is what is in the codebase today, what we are standardizing for Phase 2, and what is on the long-horizon path.",
      columns: [
        {
          label: "Live in production today",
          status: "live" as const,
          items: [
            "Append-only audit log on every privileged action",
            "Real RBAC across 8 institutional role surfaces",
            "Verified institutional service directory open to public discovery",
            "Scoped consent capture at intake with revocation surface",
            "Hardened auth: login lockout, 12-hour server-revocable sessions",
          ],
        },
        {
          label: "Standardizing for Phase 2",
          status: "phase2" as const,
          items: [
            "Signed envelope schema (identity hash + scope + reason + signature)",
            "Partner-bound recognition API for scoped institutional handoff",
            "Public OpenAPI publication with a governed extension process",
            "Cross-organization deduplication and identity-match signals",
            "Field-tested consent token format with partner governance review",
          ],
        },
        {
          label: "Long-horizon (Phase 3+)",
          status: "future" as const,
          items: [
            "Region-partitioned recognition across multiple humanitarian theatres",
            "Independent security review (SOC 2 alignment) and third-party penetration testing",
            "Pluggable regional residency for jurisdictional compliance",
            "Open governance for participating institutions — no single-vendor lock-in",
            "Permanent open standard — the layer is the public good, not the vendor",
          ],
        },
      ],
      caveat: "Where we are not yet integrated, we say architecture and readiness. Where we are operating, we say live. We do not blur the two.",
    },
    pathways: {
      title: "Where SWIFT touches the live product today.",
      sub: "Phase 1 of the protocol is already wired into the surfaces beneficiaries and partners use. Each pathway is a real entry point into the coordination layer.",
      items: [
        { label: "Request aid", href: "/request-aid", desc: "Captures the case and scoped consent — the origin step of every protocol flow." },
        { label: "Track case", href: "/track", desc: "Beneficiaries see live status, priority, and timestamps on their case — the scaffold the Phase 2 hop-by-hop visibility will plug into." },
        { label: "Service directory", href: "/services", desc: "Phase 1 of SWIFT — verified institutional receivers, discoverable by governorate and service." },
        { label: "Partner registration", href: "/register", desc: "Onboards new institutions into the recognition network with admin verification." },
      ],
    },
    origin: {
      eyebrow: "Gaza → world",
      title: "Born in Gaza. Built for the humanitarian world.",
      body: "Humanitarian SWIFT is being designed inside the response — by people who watched the same family register seven times across seven organizations and decided fragmentation is not a fact of nature, it is a choice. The protocol is meant to outlive its origin: a coordination standard that any humanitarian ecosystem can adopt, govern jointly, and trust because the rules are visible.",
    },
    note: "When shipped, BuildersPalestine's coordination layer will be a protocol, not a data warehouse — the design intent is that no participating institution holds beneficiary data your organization does not already see under consent. Today, only single-deployment case data exists; the protocol is the next phase.",
    spec: {
      protocolId: "RC-COORD-PROTO",
      version: "v0.1",
      status: "DRAFT",
      layer: "L05 · COORDINATION",
      origin: "GAZA · 31.5°N · 34.4°E",
      classification: "OPEN STANDARD · NON-PROPRIETARY",
      labels: {
        protocol: "Protocol",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Classification",
        sectionLabel: "Section",
      },
    },
    envelope: {
      title: "The signed envelope — the unit of transfer.",
      sub: "Every routed handoff is a signed envelope of this shape. Raw beneficiary records never travel in the envelope. The envelope is what receivers parse; the receiver-bound scope is what they read. Schema is draft and subject to partner-governance review before Phase 2 ships.",
      filename: "rc-coord-envelope.v0.1.json",
      schemaCaption: "Draft schema · subject to partner-governance review",
      lines: [
        { k: "envelope",    v: '"rc.coord.v0.1"',                                        c: "protocol id + version" },
        { k: "id",          v: '"<uuid>"',                                                c: "globally unique envelope id" },
        { k: "issued_at",   v: '"<iso8601>"',                                             c: "origin-stamped time" },
        { k: "issuer",      v: '{ "org": "<org_id>", "sig": "<ed25519>" }',               c: "signing institution" },
        { k: "subject",     v: '{ "id_hash": "<sha256>", "region": "<region>" }',         c: "hashed identity, never raw PII" },
        { k: "scope",       v: '["medical.read", "case.read"]',                           c: "what receiver may see" },
        { k: "consent",     v: '{ "granted_at": "<iso8601>", "expires_at": "<iso8601>", "revocable": true }', c: "explicit, time-bound, revocable" },
        { k: "need",        v: '{ "type": "<medical|food|shelter|...>", "urgency": "<low|med|high>" }', c: "routing hint" },
        { k: "reason",      v: '"<short_string>"',                                        c: "human-readable purpose" },
        { k: "ledger_ref",  v: '"<append_only_hash>"',                                    c: "audit-log anchor" },
      ],
      footnotes: [
        "Signed with the issuing organization's Ed25519 key.",
        "Verified by the receiver against the recognition network's published key directory.",
        "Every parse writes a new ledger entry — receivers cannot read silently.",
      ],
    },
    topology: {
      title: "Network topology — the coordination fabric.",
      sub: "Origin organizations sign envelopes. The recognition network routes them under granted scope. Destination organizations act. The audit ledger sees every hop. No node ever assembles the full beneficiary record.",
      originLabel: "Origin orgs",
      hubLabel: "Recognition network",
      destLabel: "Destination orgs",
      auditLabel: "Audit ledger",
      legend: [
        { k: "envelope", label: "Signed envelope (consent-bound)" },
        { k: "audit", label: "Append-only ledger entry (every hop)" },
      ],
      footnote: "The fabric carries routing metadata and signed envelopes — never raw clinical content. Receivers see only scopes the issuer granted.",
    },
    specFooter: {
      version: "RC-COORD-PROTO · v0.1 · DRAFT",
      governance: "This is an open-standard draft authored inside the response. Phase 2 publication will go through partner-governance review and an independent security audit before any cross-organization envelopes route in production.",
      contact: "Institutional partners and standards reviewers: write to partners@builderspalestine.com.",
    },
  },

  roles: {
    spec: {
      protocolId: "RC-ROLE-MATRIX",
      version: "v1.0",
      status: "LIVE",
      layer: "L00 · INSTITUTIONAL ACTORS",
      origin: "GAZA · 31.5°N · 34.4°E",
      classification: "REAL RBAC · ENFORCED IN PRODUCTION",
      labels: {
        protocol: "Matrix",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Classification",
        sectionLabel: "Section",
      },
    },
    eyebrow: "Multi-role architecture — institutional actors (L00)",
    title: "Eight institutional roles. One operating environment.",
    sub: "Humanitarian response is not one user. It is a beneficiary, a verifier, an operator, an auditor, a funder, an admin — each with different consent, different scope, and different accountability. BuildersPalestine is built around that reality. Eight role surfaces are wired into the live RBAC backbone today; each one sees only what it is permitted to see.",
    framework: {
      title: "Roles as system actors — not as menu items.",
      sub: "Every role is a scoped actor in the operating system. Permissions, dashboards, entry points, and audit boundaries are defined at the role level — not bolted on per-page.",
    },
    matrix: {
      title: "The role matrix.",
      sub: "Each row is a real role enforced in the backend RBAC layer. Each row carries its own entry point, its own dashboard surface, and its own audit responsibility.",
      headers: {
        code: "Code",
        role: "Role",
        sees: "Sees",
        controls: "Controls",
        entry: "Entry point",
        status: "Status",
      },
      rows: [
        { code: "BEN", role: "Beneficiary", sees: "Their own case, status, recognized partners.", controls: "Their consent — granular, revocable, time-bound.", entry: "/request-aid · /track", status: "live" as const },
        { code: "VOL", role: "Volunteer", sees: "Assigned tasks within their consented scope.", controls: "Field updates and status notes scoped to assignment.", entry: "/register (volunteer)", status: "live" as const },
        { code: "ORG", role: "NGO / Institution", sees: "Their tenant cases, scoped consents, partner directory.", controls: "Intake, case routing, partner-bound recognition.", entry: "/register (organization)", status: "live" as const },
        { code: "VER", role: "Verifier / Field worker", sees: "Cases queued for verification with reviewer-bound scope.", controls: "Verification decisions with mandatory reasoning.", entry: "/register (verifier)", status: "live" as const },
        { code: "FND", role: "Funder", sees: "Aggregate outcomes and ledger summaries — no raw cases.", controls: "Funded scopes, outcome reviews, audit chains.", entry: "Partner pathway", status: "phase2" as const },
        { code: "AUD", role: "Auditor / Oversight", sees: "Append-only ledger of every privileged action.", controls: "Read-only chain inspection — no write access to cases.", entry: "Admin grant", status: "live" as const },
        { code: "ADM", role: "Admin", sees: "Tenant configuration, user grants, system health.", controls: "Role grants, partner approvals, policy surfaces.", entry: "/admin/login", status: "live" as const },
        { code: "SUP", role: "Super-admin / Steward", sees: "Platform governance, separation-of-duties checks.", controls: "Cross-tenant policy, emergency revocation, audit export.", entry: "Steward grant", status: "live" as const },
      ],
      liveLabel: "Live",
      phase2Label: "Roadmap",
    },
    separation: {
      title: "Separation of duties — by design, not by convention.",
      sub: "No single role can register, verify, route, audit, and close its own case. The system refuses combinations that would collapse oversight.",
      principles: [
        { t: "No self-verification", d: "An origin organization cannot be the sole verifier of its own intake. Verification routes to a scoped verifier role." },
        { t: "No silent reads", d: "Every privileged read writes a ledger entry. Auditors see who saw what, when, and under which scope." },
        { t: "No cross-tenant leakage", d: "Roles are tenant-bound. An ORG in tenant A cannot read tenant B cases — the recognition layer carries scoped envelopes only." },
        { t: "No black-box admin", d: "Admin actions (role grants, partner approvals, revocations) are append-only ledger entries reviewable by AUD." },
        { t: "Revocable by default", d: "Every role grant is revocable. A revocation is a ledger entry, not a deletion — accountability is preserved even after access ends." },
        { t: "Steward-bound emergencies", d: "Emergency cross-tenant actions require steward (SUP) grant and write a high-priority ledger entry inspected by independent oversight." },
      ],
    },
    entryPoints: {
      title: "Where each role enters the operating system.",
      sub: "There is no single front door. Each actor enters through a pathway designed for their consent boundary and accountability scope.",
      lanes: [
        { actor: "Beneficiary", path: "/request-aid", desc: "Scoped consent at intake. The case is the canonical record from this point forward.", status: "live" as const },
        { actor: "Organization / NGO", path: "/register (org)", desc: "Institutional registration with admin verification before partner-bound recognition is granted.", status: "live" as const },
        { actor: "Volunteer", path: "/register (volunteer)", desc: "Scoped to assignment-bound tasks. No standing read access to case bodies.", status: "live" as const },
        { actor: "Verifier", path: "/register (verifier)", desc: "Verifier-bound queue. Decisions require human reasoning written to the ledger.", status: "live" as const },
        { actor: "Admin", path: "/admin/login", desc: "Tenant configuration, role grants, partner approvals — all ledger-recorded.", status: "live" as const },
        { actor: "Funder & Auditor", path: "Partner pathway", desc: "Onboarded under partnership agreement with explicit scope and audit boundary.", status: "phase2" as const },
      ],
      footnote: "Every entry point writes its first ledger entry on first action — there is no anonymous arrival into the operating system.",
    },
    specFooter: {
      version: "RC-ROLE-MATRIX · v1.0 · LIVE",
      governance: "The role matrix is the real RBAC backbone — enforced in the backend, surfaced in the audit log, and reviewable by oversight. New roles only ship after their scope, dashboard, and audit boundary are defined and reviewed.",
      contact: "Institutional partners requesting a new role surface: write to partners@builderspalestine.com.",
    },
  },

  gateway: {
    spec: {
      protocolId: "RC-ACCESS-GW",
      version: "v0.2",
      status: "PARTIAL",
      layer: "L03 · ACCESS",
      origin: "GAZA · 31.5°N · 34.4°E",
      classification: "DIGNITY-PRESERVING ROUTING · CONSENT-BOUND",
      labels: {
        protocol: "Gateway",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Classification",
        sectionLabel: "Section",
      },
    },
    eyebrow: "Service Access Gateway — access layer (L03)",
    title: "From verified identity to the right service — without re-registering, re-disclosing, or re-proving.",
    sub: "A humanitarian operating system is judged by what happens after a family is recognized. BuildersPalestine's access layer routes a verified identity into the right service domain — food, shelter, medical, cash, protection, education, partner referral — under scoped consent, with refusal-safe defaults, and never as an automated denial.",
    framework: {
      title: "Service access as a layer — not as a list.",
      sub: "The access gateway is the routing surface between identity and aid. It carries scoped requests across seven institutional service domains with a uniform consent contract.",
    },
    domains: {
      title: "Seven service domains — one access contract.",
      sub: "Each domain is owned by an institutional partner under the same consent envelope. The beneficiary moves between domains without re-registering — the case, not the form, follows the family.",
      headers: {
        domain: "Domain",
        owner: "Institutional owner",
        scope: "Scope granted",
        status: "Status",
      },
      rows: [
        { domain: "Food", owner: "Food-aid NGOs · WFP-aligned partners", scope: "household.size · location · distribution.window", status: "live" as const },
        { domain: "Shelter", owner: "Shelter clusters · municipal coordinators", scope: "household.size · displacement.status · region", status: "phase2" as const },
        { domain: "Medical", owner: "Clinics · MSF-aligned partners · field medics", scope: "medical.read · urgency · referral.target", status: "phase2" as const },
        { domain: "Cash assistance", owner: "Cash-transfer NGOs · funder-bound programs", scope: "household.size · vulnerability.score · disbursement.window", status: "phase2" as const },
        { domain: "Protection", owner: "Child protection · GBV partners · case workers", scope: "case.read (restricted) · referral.target · safety.flag", status: "phase2" as const },
        { domain: "Education", owner: "Education clusters · school partners", scope: "child.count · age.bands · location", status: "future" as const },
        { domain: "Partner referral", owner: "Recognition network · scoped institutional handoff", scope: "envelope.scope · receiver.bound · ledger.write", status: "phase2" as const },
      ],
      liveLabel: "Live",
      phase2Label: "Roadmap",
      futureLabel: "Long-horizon",
    },
    flow: {
      title: "Access flow — identity to service in five governed steps.",
      sub: "Each step is consent-bound, ledger-recorded, and refusal-safe. The system never auto-denies a request — it surfaces routing, queueing, or escalation, with a human in the loop on every decision.",
      steps: [
        { t: "Recognized identity", d: "Beneficiary arrives with a verified identity hash — no re-registration, no re-disclosure of trauma.", status: "live" as const },
        { t: "Request capture", d: "The need is captured with scoped consent: which domain, which institution, which urgency.", status: "live" as const },
        { t: "Triage + scoring", d: "Transparent rule-based scoring runs with the human reviewer in the loop. The system never decides alone.", status: "live" as const },
        { t: "Routing", d: "The signed envelope is routed to the most-capable scoped receiver in the recognition network.", status: "phase2" as const },
        { t: "Service + tracking", d: "Service is delivered. The beneficiary tracks status. Every hop is written to the append-only audit ledger.", status: "live" as const },
      ],
    },
    principles: {
      title: "Access principles — what the gateway refuses to do.",
      sub: "Access layers can be weaponized as gatekeepers. We name the failure modes the gateway refuses, so what it does can be trusted.",
      items: [
        { t: "Never auto-denies", d: "The system never closes a request without a human decision against published rules. Refusal is auditable, never silent." },
        { t: "Never re-registers", d: "A recognized identity is recognized across domains. Families are not asked to retell their story to access a second service." },
        { t: "Never centralizes raw data", d: "Domain owners receive scoped envelopes — not the full case. The raw record is never assembled outside the consent boundary." },
        { t: "Never gates on payment", d: "Access is never priced. Funder-bound programs run inside their own scope without making aid conditional on a transaction." },
        { t: "Never overrides consent", d: "Even an admin cannot route a case outside the consent the beneficiary granted. Emergency cross-scope routing requires steward grant and ledger write." },
        { t: "Never silent on failure", d: "When a domain has no capacity, the gateway surfaces the queue position, the wait, and the escalation path — not a closed door." },
      ],
    },
    specFooter: {
      version: "RC-ACCESS-GW · v0.2 · PARTIAL",
      governance: "Live domains operate under the same consent contract as the rest of the OS. Roadmap domains will only ship after their institutional owner, scope schema, and ledger boundary are defined and reviewed.",
      contact: "Institutional service partners: write to partners@builderspalestine.com.",
    },
  },

  infra: {
    spec: {
      protocolId: "RC-INFRA-STACK",
      version: "v0.3",
      status: "PARTIAL",
      layer: "L-INFRA · DEPLOYMENT + RESILIENCE",
      origin: "GAZA · 31.5°N · 34.4°E",
      classification: "ARCHITECTURE TODAY · HARDENING ON ROADMAP",
      labels: {
        protocol: "Stack",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Classification",
        sectionLabel: "Section",
      },
    },
    eyebrow: "Infrastructure + resilience — deployment layer",
    title: "Architecture you can review. Resilience built for fragile contexts.",
    sub: "Infrastructure for humanitarian response cannot promise five-nines from a press release. BuildersPalestine publishes its actual architecture, what is hardened today, and what is on the path to independent review — so institutional partners can evaluate the platform on the same standards they apply to their own systems.",
    framework: {
      title: "An architecture posture, not a stack logo wall.",
      sub: "Each layer below names the technology in production, what it is responsible for, and its current hardening status. We do not claim a posture we cannot defend.",
    },
    stack: {
      title: "The technology stack — honest layering.",
      sub: "Every row is wired in production today unless explicitly labeled Roadmap. Implementations subject to ongoing security review and partner-governance feedback.",
      headers: {
        layer: "Layer",
        tech: "Technology in use",
        role: "Role in the OS",
        status: "Status",
      },
      rows: [
        { layer: "Front-end", tech: "React · TypeScript · Vite · Tailwind", role: "Bilingual (AR/EN) RTL-first interfaces for beneficiaries, partners, admins.", status: "live" as const },
        { layer: "API surface", tech: "Node.js · Express · OpenAPI", role: "Typed REST surface generated from a single OpenAPI spec — clients regenerated from one source of truth.", status: "live" as const },
        { layer: "Data store", tech: "PostgreSQL · Drizzle ORM", role: "Relational store for cases, partners, audit ledger, and RBAC grants. Schema-migrated, not hand-written.", status: "live" as const },
        { layer: "Auth + sessions", tech: "Hardened auth · 12h server-revocable sessions · login lockout", role: "Session-bound auth with revocation, lockout, and append-only audit on every privileged action.", status: "live" as const },
        { layer: "Audit ledger", tech: "Append-only Postgres + ledger anchors", role: "Every privileged read and write writes a ledger entry — auditors see the chain end-to-end.", status: "live" as const },
        { layer: "AI / triage", tech: "Transparent rule engine + human review", role: "Rule-based triage scoring with the human reviewer in the loop — no opaque model decides.", status: "live" as const },
        { layer: "Object storage", tech: "Cloud-backed object storage", role: "Scoped storage for verification artefacts under per-tenant access policies.", status: "phase2" as const },
        { layer: "Observability", tech: "Structured logging · request tracing", role: "Operational visibility for ledger activity, latency budgets, and error budgets.", status: "phase2" as const },
        { layer: "Security review", tech: "Independent security audit · SOC 2 alignment", role: "Third-party penetration testing and SOC 2 alignment before cross-organization envelopes route in production.", status: "future" as const },
      ],
      liveLabel: "Live",
      phase2Label: "Roadmap",
      futureLabel: "Long-horizon",
    },
    deployment: {
      title: "Deployment posture — what ships, how it ships.",
      sub: "Infrastructure discipline matters more than a fancy diagram. We name the deployment posture today and the path to multi-region resilience.",
      principles: [
        { t: "Single-region deployment today", d: "The platform runs as a single-region deployment with daily encrypted snapshots. No silent multi-region claim — what we run is what we say." },
        { t: "Schema-managed migrations", d: "Database changes ship through versioned, reviewable migrations. No hand-edited production state, no surprise schema drift." },
        { t: "Typed API contract", d: "One OpenAPI spec generates server types and client SDKs. Partner integrations review the same contract our own clients consume." },
        { t: "Reproducible builds", d: "Front-end and API ship from the same monorepo with deterministic builds — every release is reproducible and auditable." },
        { t: "Region-partitioned roadmap", d: "Region-partitioned recognition and pluggable jurisdictional residency are on the Phase 3 path — not claimed as live." },
        { t: "No vendor lock-in by design", d: "OpenAPI surface, append-only ledger, and standard envelope schema mean participating institutions are not locked into the vendor." },
      ],
    },
    resilience: {
      title: "Resilience for fragile environments — designed where the network is unreliable.",
      sub: "Infrastructure built inside the response is built for power loss, intermittent connectivity, and bandwidth scarcity. These are real engineering constraints, not slogans.",
      principles: [
        { t: "Tolerates flaky connectivity", d: "Critical flows (intake, triage, status) are designed to retry safely. The system never silently loses a submission." },
        { t: "Bandwidth-aware front-end", d: "Front-end is semantic-first, RTL-first, and lean — no megabyte-heavy SPAs that fail on field connections." },
        { t: "Daily encrypted snapshots", d: "Database snapshots are encrypted at rest and rotated. Recovery procedures are documented and rehearsed." },
        { t: "Server-revocable sessions", d: "12-hour server-revocable sessions mean a compromised device can be cut off centrally — without rebuilding global trust." },
        { t: "Refusal-safe defaults", d: "When a downstream service is unavailable, the system queues with a visible status — never silently drops a beneficiary request." },
        { t: "Independent review on the path", d: "Multi-region failover, third-party penetration testing, and SOC 2 alignment are explicitly Phase 3 — we ship hardening before we claim it." },
      ],
    },
    specFooter: {
      version: "RC-INFRA-STACK · v0.3 · PARTIAL",
      governance: "This is the architecture posture as it exists today. Hardening claims are explicitly labeled Live or Roadmap. Independent security review and SOC 2 alignment will ship before any cross-organization envelopes route in production.",
      contact: "Security reviewers and infrastructure partners: write to security@builderspalestine.com.",
    },
  },

  governance: {
    spec: {
      protocolId: "RC-GOV-LEDGER",
      version: "v0.2",
      status: "PARTIAL",
      layer: "L-GOV · GOVERNANCE + ACCOUNTABILITY",
      origin: "GAZA · 31.5°N · 34.4°E",
      classification: "FUNDER + AUDITOR REVIEWABLE",
      labels: {
        protocol: "Charter",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Classification",
        sectionLabel: "Section",
      },
    },
    eyebrow: "Governance + accountability — oversight layer",
    title: "Reviewable by funders. Accountable to oversight. Refusable to no one.",
    sub: "Humanitarian platforms either earn institutional trust or they don't. BuildersPalestine publishes the controls that funders, auditors, and oversight bodies need to verify before they recommend, fund, or integrate. Every claim below is grounded in the live audit ledger or explicitly labeled Roadmap.",
    framework: {
      title: "Governance as a layer — not a policy PDF.",
      sub: "Permissions, audit, ethical-AI posture, and funder transparency are encoded in the platform itself. Reviewers do not have to take our word — they review the ledger.",
    },
    controls: {
      title: "The control surface — what oversight can verify.",
      sub: "Each row is a control surface that an auditor can inspect today, plus the standardization step on the Phase 3 path. We do not promise transparency we cannot prove.",
      headers: {
        control: "Control",
        what: "What it covers",
        verifies: "How oversight verifies",
        status: "Status",
      },
      rows: [
        { control: "Append-only audit log", what: "Every privileged read and write — by whom, on what, when, under which scope.", verifies: "Read-only ledger inspection by AUD role.", status: "live" as const },
        { control: "Real RBAC", what: "Eight enforced roles with separation of duties — no role can collapse the chain.", verifies: "Role grants and changes are themselves ledger entries.", status: "live" as const },
        { control: "Scoped consent at intake", what: "Consent captured at intake with scope, expiry, and revocation surface.", verifies: "Consent grants and revocations are inspectable by AUD.", status: "live" as const },
        { control: "Server-revocable sessions", what: "12-hour sessions revocable centrally, with login lockout on abuse.", verifies: "Session revocations and lockouts are ledger-recorded.", status: "live" as const },
        { control: "Funder transparency portal", what: "Aggregate outcome and ledger summaries scoped to funded programs.", verifies: "Funder reads aggregate-only views — never raw cases.", status: "phase2" as const },
        { control: "Independent security audit", what: "Third-party penetration test + SOC 2 alignment.", verifies: "External report published to participating institutions.", status: "future" as const },
        { control: "Open governance for the standard", what: "Partner-governance review of envelope schema and recognition API.", verifies: "Versioned standard with public extension process.", status: "phase2" as const },
        { control: "Ethical-AI posture", what: "No black-box scoring · no autonomous denial · published rules · bias review cadence.", verifies: "Rule definitions and human-decision logs are inspectable.", status: "live" as const },
      ],
      liveLabel: "Live",
      phase2Label: "Roadmap",
      futureLabel: "Long-horizon",
    },
    funder: {
      title: "Funder confidence — what the platform proves, not what it promises.",
      sub: "Funders need to see reduction in duplication, integrity of disbursement scope, and visible follow-through. The platform is built so each of these is a ledger fact, not a marketing claim.",
      items: [
        { t: "Reduces duplication structurally", d: "One verified identity is recognized across partner organizations — funded programs do not pay for the same household twice." },
        { t: "Funded scope is enforced", d: "Funder-bound programs run inside their granted scope. The system refuses routing outside the scope without a steward override and ledger write." },
        { t: "Outcome reads, not raw cases", d: "Funders see aggregate outcome and ledger summaries scoped to their programs — never raw beneficiary records." },
        { t: "Continuity across institutions", d: "When a beneficiary moves between partner organizations, the case follows. Funded outcomes are not lost in fragmentation." },
        { t: "Refusal is auditable", d: "Every denial of aid is a human decision against published rules with a ledger entry — never a silent gatekeeping action." },
        { t: "No data resale, ever", d: "Beneficiary data is never sold, monetized, or shared outside the consent boundary. This is enforced in the platform, not promised in a footer." },
      ],
    },
    differentiation: {
      title: "What this is — and is not.",
      sub: "Category clarity is part of accountability. We name what the platform refuses to be, so what it is can be evaluated honestly.",
      notLabel: "Not this",
      isLabel: "This",
      notList: [
        "An NGO microsite with a donate button",
        "A donor-facing CRM with charity branding",
        "A simple beneficiary case tracker",
        "A digital ID app with no coordination layer",
        "A thin AI wrapper over a generic intake form",
        "A vendor-locked SaaS with proprietary data",
      ],
      isList: [
        "An operating system for humanitarian response, born in Gaza",
        "A consent-bound coordination layer between institutions",
        "A reviewable RBAC + audit backbone for oversight",
        "A transparent triage layer with a human always in the loop",
        "An open standard with partner-governed extension process",
        "A platform whose claims are grounded in a ledger an auditor can read",
      ],
    },
    specFooter: {
      version: "RC-GOV-LEDGER · v0.2 · PARTIAL",
      governance: "Live controls are enforced in the platform and reviewable by oversight today. Roadmap controls (independent security audit, funder transparency portal, public open governance) will publish their reports and process documents as they ship — never before.",
      contact: "Funders, auditors, and oversight reviewers: write to oversight@builderspalestine.com.",
    },
  },

  scenarios: {
    spec: {
      protocolId: "RC-SCENARIOS",
      version: "v1.0",
      status: "DEMO",
      layer: "L-DEMO · END-TO-END WALKTHROUGHS",
      origin: "GAZA · 31.5°N · 34.4°E",
      classification: "ILLUSTRATIVE · GROUNDED IN LIVE PRODUCT",
      labels: {
        protocol: "Scenarios",
        version: "Version",
        status: "Status",
        layer: "OS layer",
        origin: "Origin",
        classification: "Classification",
        sectionLabel: "Scenario",
      },
    },
    eyebrow: "Scenario walkthroughs — what the OS feels like in motion",
    title: "Five end-to-end journeys. One coordinated operating environment.",
    sub: "Reviewers asked what BuildersPalestine looks like in practice. These are the five journeys most representative of the operating system in action — the beneficiary, the partner organization, the routed case, the funder, and the voice-first user. Each step names the role, the state, and the audit fact left behind. Personas are illustrative; the workflow steps are grounded in the live product surfaces and the published spec sheets.",
    framework: {
      title: "How to read these scenarios.",
      sub: "Every scenario carries a persona note (illustrative), the involved role codes from the L00 matrix, the live or roadmap status of each step, and the audit fact written to the ledger. Where a step is on the roadmap, it is labeled — never blurred with what is live today.",
    },
    legendLive: "Live in product today",
    legendRoadmap: "On the protocol roadmap",
    personaLabel: "Persona",
    rolesLabel: "Roles",
    outcomeLabel: "Outcome",
    auditLabel: "Audit fact",
    illustrativeNote: "Persona is illustrative; workflow steps reference real product surfaces and the published spec sheets (RC-COORD-PROTO, RC-AIOPS, RC-ROLE-MATRIX, RC-ACCESS-GW, RC-INFRA-STACK, RC-GOV-LEDGER).",
    list: [
      {
        n: "01",
        title: "Beneficiary journey — from request to recognized identity.",
        persona: "A displaced family in Gaza North · Camp 4 needs medical follow-up after first verification.",
        roles: ["BEN", "VER", "ORG"],
        steps: [
          { t: "Request aid", d: "Family submits a scoped request via /request-aid with explicit consent at intake.", status: "live" as const, audit: "ledger: case.created · scope captured" },
          { t: "Triage scoring", d: "Transparent rule-based triage scores the case. The reviewer sees the score and the reasoning.", status: "live" as const, audit: "ledger: triage.scored · rules.version pinned" },
          { t: "Human verification", d: "A scoped verifier reviews the case with mandatory written reasoning before a decision.", status: "live" as const, audit: "ledger: verification.recorded · reviewer.id logged" },
          { t: "Recognized identity", d: "The verified case becomes the canonical record. The family tracks status from /track.", status: "live" as const, audit: "ledger: identity.recognized · canonical.set" },
          { t: "Continuity across services", d: "When a second service is needed, the case follows the family — no re-registration, no re-disclosure.", status: "phase2" as const, audit: "ledger: continuity.event · scope.granted" },
        ],
        outcome: "One verified identity, recognized once, never re-registered — the foundation every other scenario depends on.",
      },
      {
        n: "02",
        title: "Partner intake journey — institution onboards into the recognition network.",
        persona: "A local NGO in Khan Yunis offering shelter coordination requests partner status.",
        roles: ["ORG", "ADM", "AUD"],
        steps: [
          { t: "Partner registration", d: "Organization submits a real partnership request via /register with verifiable institutional context.", status: "live" as const, audit: "ledger: partner.requested · org.fields hashed" },
          { t: "Admin review", d: "Admin reviews the request with mandatory decision context before approval or rejection.", status: "live" as const, audit: "ledger: partner.decision · admin.id logged" },
          { t: "Notification", d: "Approval or rejection is communicated back to the partner with reasoning.", status: "live" as const, audit: "ledger: partner.notified · channel logged" },
          { t: "Directory listing", d: "Approved partners appear in the public service directory with self-edit access to their listing.", status: "live" as const, audit: "ledger: directory.published · partner.scope set" },
          { t: "Recognition handoff", d: "The partner becomes a scoped receiver in the recognition network with a partner-bound recognition API.", status: "phase2" as const, audit: "ledger: recognition.granted · scope.published" },
        ],
        outcome: "A new institution joins the recognition network only after admin review and ledger-anchored approval — never silently.",
      },
      {
        n: "03",
        title: "Routed case journey — one envelope, four scoped actors.",
        persona: "A medical case originated by NGO A is routed under consent to clinic B and observed by funder C and auditor D.",
        roles: ["ORG", "VER", "FND", "AUD"],
        steps: [
          { t: "Origin signs envelope", d: "NGO A composes a signed envelope per the RC-COORD-PROTO schema: identity hash + scope + reason + signature.", status: "phase2" as const, audit: "ledger: envelope.signed · issuer.org logged" },
          { t: "Recognition routing", d: "The recognition network routes the envelope under granted scope — payload never travels beyond consent.", status: "phase2" as const, audit: "ledger: envelope.routed · scope.bound" },
          { t: "Scoped destination read", d: "Clinic B reads only the medical scope it was granted — not the full case.", status: "phase2" as const, audit: "ledger: envelope.parsed · receiver.id logged" },
          { t: "Funder outcome read", d: "Funder C sees aggregate outcome scoped to the funded program — never raw cases.", status: "phase2" as const, audit: "ledger: outcome.read · scope.aggregate" },
          { t: "Auditor inspection", d: "Auditor D reads the append-only chain end-to-end — every hop, every scope, every timestamp.", status: "live" as const, audit: "ledger: audit.read · chain.complete" },
        ],
        outcome: "Four institutions act on one case under one consent — and no actor ever assembles the full beneficiary record.",
      },
      {
        n: "04",
        title: "Funder visibility journey — from program funding to outcome certainty.",
        persona: "A humanitarian funder backs a cash-assistance program across two governorates and needs ledger-grounded visibility.",
        roles: ["FND", "ADM", "AUD"],
        steps: [
          { t: "Funded scope is enforced", d: "The funder's program runs inside the granted scope. Routing outside requires a steward override and ledger entry.", status: "phase2" as const, audit: "ledger: scope.enforced · program.id pinned" },
          { t: "Aggregate outcome reads", d: "Funder reads aggregate outcome and ledger summaries — never raw beneficiary records.", status: "phase2" as const, audit: "ledger: aggregate.read · scope.bound" },
          { t: "Duplication signal", d: "Recognition network signals when households are recognized across partners — funded programs do not pay twice.", status: "phase2" as const, audit: "ledger: dedup.signal · match.score logged" },
          { t: "Continuity confirmation", d: "When beneficiaries move between partners, continuity-of-care events are written to the ledger.", status: "phase2" as const, audit: "ledger: continuity.event · partners.linked" },
          { t: "Refusal-safe transparency", d: "Every denial of aid is a ledger entry against published rules — funders see nothing was silently gatekept.", status: "live" as const, audit: "ledger: refusal.recorded · rule.version" },
        ],
        outcome: "Outcome certainty without raw-case access — funder confidence grounded in the ledger, not the brochure.",
      },
      {
        n: "05",
        title: "Voice-first journey — accessibility and dignity at intake.",
        persona: "An elderly relative with low literacy and limited vision needs to register on behalf of the household.",
        roles: ["BEN", "VOL", "VER"],
        steps: [
          { t: "Voice-supported capture", d: "Voice-supported capture and pictographic confirmation surfaces are designed to make intake possible without literacy.", status: "phase2" as const, audit: "ledger: intake.modality · accessibility flag" },
          { t: "Volunteer-assisted scope", d: "If a volunteer assists, the assistance is recorded — the case still belongs to the beneficiary.", status: "live" as const, audit: "ledger: assist.recorded · volunteer.id logged" },
          { t: "Scoped consent in plain voice", d: "Consent scope is read aloud in plain Arabic and confirmed before any envelope is composed.", status: "phase2" as const, audit: "ledger: consent.captured · modality.voice" },
          { t: "Verification with dignity", d: "Verifier reviews with the same mandatory reasoning — voice-first paths get the same audit standard.", status: "live" as const, audit: "ledger: verification.recorded · path.voice" },
          { t: "Status read aloud", d: "Case status is available read-aloud and pictographically — tracking is not literacy-gated.", status: "phase2" as const, audit: "ledger: status.read · modality logged" },
        ],
        outcome: "Dignity-preserving intake for the user the system is most often built without — accessibility as infrastructure, not afterthought.",
      },
    ],
    specFooter: {
      version: "RC-SCENARIOS · v1.0 · DEMO",
      governance: "These scenarios are illustrative narratives composed to help reviewers, funders, and partners walk the operating system end-to-end. Live steps reference real product surfaces today. Roadmap steps reference the published spec sheets and will only ship when their consent, audit, and human-review scaffolding is in place.",
      contact: "Reviewers requesting a guided walkthrough: write to demo@builderspalestine.com.",
    },
  },

  roadmap: {
    eyebrow: "Roadmap to a global standard",
    title: "From Gaza, outward — a milestone path, not a forecast.",
    sub: "Each phase ships when its predecessor is verifiably operating in the field. We publish milestones, not press releases.",
    phaseLabel: "Phase",
    phases: [
      {
        n: "01",
        title: "Origin · built and operating",
        status: "Operating today",
        live: true,
        bullets: [
          "Built and run inside Gaza by people inside the response.",
          "Hardened auth, real RBAC across 8 roles, append-only audit log.",
          "Real aid intake with live triage scoring on every submission.",
          "Public service directory live — active institutional partners discoverable by governorate and service type.",
          "Bilingual end-to-end · Arabic-default with full RTL.",
        ],
      },
      {
        n: "02",
        title: "Regional pilots · partner-bound deployment",
        status: "In planning",
        live: false,
        bullets: [
          "2–3 NGO operators integrated against the recognition API.",
          "First cross-organization recognition events in real operations.",
          "Field-tested consent-token format with partner governance review.",
          "Independent accessibility audit and remediation cycle.",
        ],
      },
      {
        n: "03",
        title: "Cross-region recognition · federated scale",
        status: "On roadmap",
        live: false,
        bullets: [
          "Region-partitioned recognition across multiple humanitarian theatres.",
          "Independent security review (SOC 2 alignment) and third-party penetration testing.",
          "Pluggable regional residency for jurisdictional compliance.",
          "Public OpenAPI standard with governed extension process.",
        ],
      },
      {
        n: "04",
        title: "One million recognized identities",
        status: "Long-horizon ambition",
        live: false,
        bullets: [
          "One million verified humanitarian identities across a public, governed standard.",
          "Open governance for participating institutions — no single-vendor lock-in.",
          "Regional language and dialect coverage beyond Arabic + English.",
          "Permanent open standard — the layer is the public good, not the vendor.",
        ],
      },
    ],
    note: "We will mark a phase complete only when its outcomes are visibly running. Until then, every claim above is labeled honestly.",
  },
};

const HOME_AR: HomeContent = {
  hero: {
    tag: "وُلدت في غزّة · نظام التشغيل الإنساني للسياقات الهشّة",
    titleA: "هويّة سياديّة واحدة",
    titleB: "لكلّ إنسان يحاول العالم الوصول إليه.",
    sub: "بنّاؤو فلسطين نظام تشغيل إنساني يُبنى في غزّة — طبقة هويّة وثقة ووصول وتنسيق سياديّة للمؤسّسات المستجيبة في الأزمات. يُتحقَّق منها مرّةً واحدة، ويُعترَف بها بالموافقة، ومُدقَّقة من الطرف للطرف — حتى لا تُسجَّل العائلات مرّةً بعد مرّة، ولا تتكرّر، ولا تضيع بين المنظمات.",
    ctaPartner: "طلب شراكة",
    ctaExplore: "استكشاف المنصّة",
    trust1: "مقيَّدة بالموافقة · لا تُباع البيانات",
    trust2: "هدف WCAG 2.1 AA · HTML دلاليّ أوّلاً",
    trust3: "مفتوحة وقابلة للتشغيل البيني بالتصميم",
  },
  preview: {
    url: "id.builderspalestine.com / verified-profile",
    verifiedIdentity: "هويّة مُوثَّقة",
    person: "أحمد أشرف — مستفيد",
    aiVerified: "موثّقة بالذكاء الاصطناعي",
    rows: [
      { k: "بصمة الهويّة", v: "rc:0x8a4f…91b2", mono: true },
      { k: "معترف بها من", v: "12 منظمة شريكة", mono: false },
      { k: "المنطقة", v: "شمال غزّة · مخيّم 4", mono: false },
      { k: "آخر تحقّق", v: "قبل دقيقتين", mono: false, strong: true },
    ],
    okVoice: "الصوت ✓",
    okImage: "الصورة ✓",
    okConsent: "الموافقة ✓",
    networkLabel: "شبكة الاعتراف",
    networkTitle: "اعتراف متبادل عبر 12 منظمة",
    nodes: ["منظمة الصحّة", "أونروا", "منظمة محلية", "عيادة ميدانية", "جهة مانحة", "متطوّع"],
  },
  trustbar: [
    "بُنيت لأجل غزّة",
    "هدف WCAG 2.1 AA",
    "تجزئة كلمات المرور Scrypt",
    "جلسات Bearer",
    "صلاحيات بثمانية أدوار",
    "سجلّ تدقيق غير قابل للتعديل",
    "PostgreSQL مُعَلَّمة",
    "مواصفة OpenAPI",
  ],
  entry: {
    eyebrow: "توجيه الدخول",
    title: "اعرف من أين تبدأ. شاشة واحدة، ستّ فئات جمهور، ومرجع جاهزيّة صادق مشترك.",
    sub: "بنّاؤو فلسطين منصّة واحدة تقرأها غرف مختلفة جدًّا. هذا الشريط يُوجِّه كلّ جمهور جادّ إلى القسم الذي يهمّه أوّلاً، ويُسمّي البداية الخاطئة، ويعطي جهة تواصل واحدة — لكي تقرأ طاولة مختلطة الموقع نفسه دون أن يتحدّث أحدها بمعزل عن الآخر.",
    routes: [
      { role: "مُشغِّل المنظَّمة",       start: "بوّابة الوصول للخدمات",     startAnchor: "#access-gateway", also: "مصفوفة قيمة التجربة",  alsoAnchor: "#pilot-value", contact: "pilots@builderspalestine.com",  wrong: "لا تبدأ بشفافيّة المموِّلين — هي مقترنة، لا قيادة." },
      { role: "المموِّل · الرقابة",     start: "حزم الإطلاق (PKG-04)",      startAnchor: "#rollout",        also: "سجلّ الحوكمة",          alsoAnchor: "#governance",  contact: "pilots@builderspalestine.com",  wrong: "لا تبدأ من اللوحات — هي ضمن نطاق الشريك، لا نطاق المموِّل." },
      { role: "المراجع التقنيّ",        start: "معماريّة النظام",            startAnchor: "#sys-arch",       also: "مصفوفة القدرات",       alsoAnchor: "#exec-ready",  contact: "review@builderspalestine.com",  wrong: "لا تبدأ من التموضع التسويقيّ — ابدأ من الطبقات." },
      { role: "المُقَيِّم المؤسَّسيّ",     start: "جاهزيّة التنفيذ",            startAnchor: "#exec-ready",     also: "سُلَّم نضج الإطلاق",      alsoAnchor: "#rollout",     contact: "review@builderspalestine.com",  wrong: "لا تبدأ من العرض الحيّ — ابدأ ممّا نرفض شحنه." },
      { role: "التنفيذيّ · صانع القرار", start: "خريطة المراجع",             startAnchor: "#reviewer-map",   also: "موجز التجربة",         alsoAnchor: "#pilot",       contact: "demo@builderspalestine.com",    wrong: "لا تبدأ بتعمّق المعماريّة — اقرأ الخريطة أوّلاً." },
      { role: "شريك التجربة",          start: "موجز التجربة",              startAnchor: "#pilot",          also: "مصفوفة قيمة التجربة",  alsoAnchor: "#pilot-value", contact: "pilots@builderspalestine.com",  wrong: "لا تبدأ من دليل الخدمات العامّ — هو السطح، لا النطاق." },
    ],
    routeLabels: { start: "ابدأ هنا", also: "ثمّ اقرأ", contact: "جهة تواصل موجَّهة", wrong: "بداية خاطئة" },
    readinessLabel: "مرجع جاهزيّة صادق مشترك",
    readinessNote: "كلّ قدرة على هذا الموقع تحمل حالة منشورة — حيّ، أو MVP، أو جاهز للتجربة، أو خارطة طريق — في مصفوفة القدرات داخل جاهزيّة التنفيذ. لا شيء على هذه الصفحة يُعرض أبعد ممّا يُظهره صفّه في تلك المصفوفة. الرفض يُعرض كما تُعرض النجاحات.",
    readinessLink: { href: "#exec-ready", text: "افتح مصفوفة القدرات" },
  },

  reviewerMap: {
    spec: {
      protocolId: "RC-REVIEWER-MAP",
      version: "v1.0",
      status: "دليل",
      layer: "L-GUIDE · ابدأ من هنا",
      origin: "غزّة · 31.5°ش · 34.4°ق",
      classification: "تَوجيه · فهرس قابل للتنقّل",
      labels: {
        protocol: "خريطة المراجع",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "الأصل",
        classification: "التصنيف",
        sectionLabel: "الخريطة",
      },
    },
    eyebrow: "ابدأ من هنا — خريطة موجَّهة للمراجع",
    title: "إن كان لديك ثماني دقائق، فهذا هو المسار خلال بنّاؤو فلسطين.",
    sub: "بنّاؤو فلسطين منشورة كسبع ورقات مواصفات، لا كموقع تسويقيّ. هذه الخريطة هي فهرس \"ابدأ من هنا\" لمراجعي المنح والشركاء والمموِّلين والمحكَّمين. تُلخِّص ما هو بنّاؤو فلسطين في فقرة، وتُقدِّم الورقات السبع برموزها وحالاتها، وتدلّك على القسم المناسب حسب السؤال الذي جئت به. عقد صدقٍ في الأسفل — كلّ ادّعاء موسوم: حيّ، أو خارطة طريق، أو عرض.",
    summaryTitle: "ما هو بنّاؤو فلسطين في فقرة واحدة.",
    summaryBody: "بنّاؤو فلسطين نظام تشغيل إنسانيّ نشأ في غزّة. وُجد لكي لا يُسجَّل الإنسان مرّتين، ولا يُكشَف عنه مرّتين، ولا يُفقد بصمت بين المؤسَّسات. يُنشَر كمواصفة — الهويّة، التنسيق (سويفت الإنسانيّ)، عمليّات الذكاء الاصطناعيّ، معماريّة الأدوار، بوّابة الوصول للخدمات، البنية التحتيّة، الحوكمة — ولا يُشحَن إلّا حين تكون أنظمة الموافقة والتدقيق والمراجعة البشريّة لكلّ طبقة جاهزة. الأسطح الحيّة اليوم حقيقيّة. طبقات خارطة الطريق موسومة بوضوح.",
    flagshipsTitle: "الورقات السبع.",
    flagshipsSub: "كلّ ورقة بروتوكول له رمز وإصدار وحالة وطبقة في النظام. افتح أيًّا منها وستحصل على عرض ورقة مواصفات: إطار، وهيكل، وضوابط، وذيل حوكمة.",
    flagshipsHeaders: {
      id: "رمز البروتوكول",
      name: "الورقة",
      layer: "طبقة النظام",
      status: "الحالة",
      proves: "ما تُثبته",
      jump: "انتقال",
    },
    flagships: [
      { id: "RC-COORD-PROTO", name: "سويفت الإنسانيّ", layer: "L05 · التنسيق", status: "phase2" as const, statusLabel: "خارطة طريق", proves: "توجيه الحالات بين المؤسَّسات تحت موافقة محدَّدة النطاق — مغلَّف واحد، أربعة فاعلين، لا أحد يرى الحالة كاملة.", anchor: "#how-it-works" },
      { id: "RC-AIOPS", name: "مركز عمليّات الذكاء الاصطناعيّ", layer: "L04 · الذكاء", status: "phase2" as const, statusLabel: "جزئيّة", proves: "فرز شفّاف قائم على قواعد بمراجعة بشريّة إلزاميّة — لا تقدير معتم، لا رفض آليّ.", anchor: "#ai" },
      { id: "RC-ROLE-MATRIX", name: "معماريّة الأدوار", layer: "L00 · الفاعلون المؤسَّسيّون", status: "live" as const, statusLabel: "حيّ", proves: "ثمانية أدوار مفروضة بفصل المسؤوليّات — مكتوبة في صلاحيّات النظام العاملة.", anchor: "#roles" },
      { id: "RC-ACCESS-GW", name: "بوّابة الوصول للخدمات", layer: "L03 · الوصول", status: "phase2" as const, statusLabel: "جزئيّة", proves: "سبعة مجالات خدمة، تدفّق وصول من خمس خطوات، وستّة مبادئ آمنة على الرفض.", anchor: "#access-gateway" },
      { id: "RC-INFRA-STACK", name: "البنية التحتيّة والمرونة", layer: "L-INFRA · المنصّة", status: "phase2" as const, statusLabel: "جزئيّة", proves: "وضع معماريّ حقيقيّ — تسع طبقات تقنيّة، مبادئ نشر، مرونة لبيئات هشّة.", anchor: "#infrastructure" },
      { id: "RC-GOV-LEDGER", name: "الحوكمة والمساءلة", layer: "L-GOV · الرقابة", status: "phase2" as const, statusLabel: "جزئيّة", proves: "ثمانية ضوابط قابلة للتحقّق — صلاحيّات، سجلّ، موافقة محدَّدة النطاق، سجلّات رفض، مراجعة مستقلّة على المسار.", anchor: "#governance" },
      { id: "RC-SCENARIOS", name: "السيناريوهات الشاملة", layer: "L-DEMO · من الطرف للطرف", status: "phase2" as const, statusLabel: "عرض", proves: "خمسة مسارات كاملة — مستفيد، شريك، حالة مُوجَّهة، مموِّل، بدء بالصوت — بأثر سجلّ في كلّ خطوة.", anchor: "#scenarios" },
    ],
    questionsTitle: "اقرأ حسب السؤال.",
    questionsSub: "إن جئت بسؤال محدَّد، انتقل مباشرةً إلى القسم الذي يُجيبه.",
    questions: [
      { q: "أنا مراجع منح — ماذا يفعل بنّاؤو فلسطين فعلًا؟", a: "اقرأ المهمّة، ثمّ معماريّة الأدوار (حيّ، RC-ROLE-MATRIX)، ثمّ السيناريوهات الشاملة (RC-SCENARIOS).", anchor: "#scenarios" },
      { q: "أنا مراجع أمنيّ — هل يمكنني التحقّق من الضوابط؟", a: "اقرأ ورقة البنية التحتيّة (RC-INFRA-STACK) وسجلّ الحوكمة (RC-GOV-LEDGER). كلاهما يُسرد كلّ ضابط بحالته ومسار التحقّق منه.", anchor: "#governance" },
      { q: "أنا مموِّل — ما الذي يحمي نطاقي المموَّل؟", a: "اقرأ سيناريو رؤية المموِّل في RC-SCENARIOS §04 وقسم ثقة المموِّل في RC-GOV-LEDGER §03.", anchor: "#governance" },
      { q: "أنا منظَّمة شريكة — كيف ألتحق؟", a: "اقرأ سيناريو التحاق الشريك في RC-SCENARIOS §02 وتدفّق بوّابة الوصول للخدمات (RC-ACCESS-GW).", anchor: "#access-gateway" },
      { q: "أنا قائد إنسانيّ — لماذا هو نظام تشغيل وليس منتجًا؟", a: "اقرأ خريطة معماريّة النظام (L00–L05)، ثمّ ورقة سويفت الإنسانيّ (RC-COORD-PROTO §01–§07).", anchor: "#how-it-works" },
      { q: "لديّ ثماني دقائق — ما أقصر قراءة موثوقة؟", a: "(1) الواجهة، (2) معماريّة الأدوار (الصلاحيّات الحيّة)، (3) السيناريوهات §03 الحالة المُوجَّهة، (4) ضوابط سجلّ الحوكمة §02.", anchor: "#roles" },
    ],
    honestyTitle: "عقد الصدق — ما هو حقيقيّ، وما هو على المسار.",
    honestySub: "كلّ ادّعاء عبر الورقات السبع موسوم. المنصّة ترفض خلط \"حيّ\" و\"خارطة طريق\". هذا هو العقد ذاته الذي يتوقّعه أيّ مراجع أمنيّ أو مراجع منح.",
    honestyItems: [
      { label: "حيّ", tone: "live" as const, body: "صلاحيّات حقيقيّة بثمانية أدوار، مصادقة مُحصَّنة، سجلّ تدقيق غير قابل للتعديل، التحاق شركاء حقيقيّ، إدارة مستخدمين للإدارة، إعدادات افتراضيّة آمنة على الرفض — كلّها قابلة للتحقّق في المنتج العامل اليوم." },
      { label: "جزئيّة", tone: "phase2" as const, body: "مركز عمليّات الذكاء الاصطناعيّ، بوّابة الوصول للخدمات، وضع البنية التحتيّة، ضوابط الحوكمة — الأطر منشورة؛ الضوابط الموسومة بخارطة الطريق لن تُشحَن إلّا حين تكون أنظمة الموافقة والتدقيق والمراجعة البشريّة جاهزة." },
      { label: "عرض", tone: "phase2" as const, body: "السيناريوهات الشاملة تستخدم شخصيّات توضيحيّة لإيصال المراجعين من الطرف للطرف. الشخصيّات معلَنة بوضوح؛ كلّ خطوة تشير إلى أسطح منتج حقيقيّة أو ورقات مواصفات منشورة — لا مقياس مُختلَق." },
      { label: "مرفوض", tone: "future" as const, body: "لا شراكات وهميّة، لا تكاملات حيّة وهميّة، لا ادّعاء SOC 2، لا ادّعاء تدقيق طرف ثالث، لا ادّعاء وقت تشغيل خماسيّ التسعات، لا إعادة بيع لبيانات المتبرّعين — أبدًا." },
    ],
    specFooter: {
      version: "RC-REVIEWER-MAP · v1.0 · دليل",
      governance: "هذه الخريطة وسيلة تنقّل، لا طبقة ادّعاء. كلّ ورقة تُشير إليها تحمل رمزها وإصدارها وحالتها وذيل حوكمتها. إن كنت تُراجع بنّاؤو فلسطين لصالح مؤسَّسة، اتّبع الخريطة — كلّ رابط يحطّ على مواصفة قابلة للتحقّق.",
      contact: "المراجعون الذين يطلبون جولة موجَّهة: راسلونا على demo@builderspalestine.com.",
    },
  },

  mission: {
    eyebrow: "المشكلة التي وُجدنا لحلّها",
    title: "المساعدة تصل، لكنّ النظام يفقد الإنسان الذي أُرسلت إليه.",
    p1: "في أزمة واحدة، قد تُسجَّل العائلة سبع مرّات — في العيادة، وطابور الغذاء، وفريق المأوى، وبرنامج التحويلات النقدية، والقافلة الطبية، والمدرسة، وقائمة النزوح. في كلّ مرّة الصدمة نفسها، وفي كلّ مرّة تأخير أكبر، وفي كلّ مرّة فرصة جديدة لأن يُهمَل الأكثر هشاشة.",
    p2: "يستبدل بنّاؤو فلسطين هذا التشتّت بهويّة إنسانية واحدة موثَّقة بالذكاء الاصطناعي — يملكها الإنسان نفسه، وتثق بها كلّ منظمة، ومصمّمة لتعمل حين لا يكون الاتصال ولا اللغة ولا القراءة ولا الأمان مضموناً.",
    metrics: [
      { k: "0", l: "نموذج يُعبّأ مرّتين" },
      { k: "1", l: "هويّة، يُعترف بها في كلّ مكان" },
      { k: "100%", l: "تدفّق بيانات قائم على الموافقة" },
    ],
  },
  who: {
    eyebrow: "لمن صُمِّمت",
    title: "صُمِّمت للناس الذين تُخفق الأنظمة الإنسانية في الوصول إليهم في أغلب الأحيان.",
    sub: "بُني بنّاؤو فلسطين حول واقع الناس الذين يصلون فعلاً — لا حول افتراضات الأنظمة المُعدَّة لاستقبالهم.",
    items: [
      { title: "اللاجئون والعائلات النازحة", copy: "هويّة محمولة تنتقل معهم عبر الحدود والمخيّمات والوكالات الشريكة، دون فقدان السجل السابق ولا الأهليّة." },
      { title: "جرحى الحرب والحالات الطبية الطارئة", copy: "تصل الحالة العاجلة الموثَّقة إلى المستجيب المناسب أوّلاً. تصنيف الأولوية مدمج في طبقة الهويّة، لا مُلحَق بها." },
      { title: "الأمّهات والرضّع والأطفال", copy: "تُرفع أولوية الحالات الهشّة (الحمل، الرضّع، المعالون) دون كشف بيانات شخصية لجهات لا تحتاج إليها." },
      { title: "ذوو الإعاقة", copy: "إدخال صوتي وصوري ومدعوم. تجارب صُمِّمت لقارئ الشاشة أوّلاً. أنماط للوصول الحركي. مصمّمة لمن يصل، لا لمن يسهل تصميم الواجهة له." },
      { title: "كبار السن والمعزولون", copy: "خطوة واحدة للتسجيل، عناصر تفاعل أكبر، تسجيل بمساعدة العائلة. لا افتراضات حول الهاتف الذكي ولا الإشارة ولا السرعة." },
      { title: "غير المتعلّمين ومحدودو القراءة", copy: "تسجيل صوتي أوّلاً باللهجات الإقليمية. تأكيدات بصرية مُصوَّرة. هويّة تُبنى دون كتابة حرف واحد." },
      { title: "المتطوّعون والعاملون الميدانيون", copy: "أدوات خفيفة للتحقّق والتوجيه والتوثيق — حتى على شبكات ضعيفة. كلّ إجراء قابل للتدقيق، وكلّ إجراء يحفظ الكرامة." },
      { title: "المنظمات والمؤسسات", copy: "توقّفوا عن إعادة بناء قاعدة البيانات نفسها في كلّ طارئ. اتصلوا مرّة واحدة بشبكة الاعتراف، واعملوا بهويّات موثَّقة وغير مكرّرة." },
    ],
  },
  pillars: {
    eyebrow: "ركائز المنصّة",
    title: "ستّ ركائز منتَج تقف خلف معيار إنساني واحد.",
    sub: "كلّ ركيزة سطحُ منتَج مُحكَم — لا مجرّد شريحة عرض. وهي مجتمعةً البنية التحتية التي طالما انتظرتها الاستجابة الدولية.",
    items: [
      { title: "تسجيل عالمي لمرّة واحدة", copy: "يدخل الإنسان النظام الإنساني مرّة واحدة. أيّ منظمة مشاركة قادرة على الاعتراف بهذه الهويّة، بموافقة صريحة — في أيّ مكان، وفي أيّ كارثة.", meta: "≤ 3 دقائق للتسجيل · يعمل دون اتصال أوّلاً" },
      { title: "تحقّق هويّة بمساعدة الذكاء الاصطناعي", copy: "تحقّق متعدّد الوسائط يجمع بين البصمة الصوتية والصورة والإشارات السياقية لتأكيد إنسان فريد — دون فرض بصمات حيوية لا يستطيع الميدان حفظها بأمان.", meta: "إشارات متعدّدة · استدلال داخل المنطقة · إنسان في الحلقة" },
      { title: "بنية بيانات آمنة تحفظ الخصوصية أوّلاً", copy: "البيانات الشخصيّة مشفّرة أثناء النقل، ولا تُشارَك إلّا عبر رموز موافقة محدودة النطاق. المنصّة، بحكم تصميمها، لا تستطيع بيع ما لا تُمَركِزه.", meta: "رموز مقيَّدة بالموافقة · مُجزَّأة بحسب المنطقة · سجلّ تدقيق غير قابل للتعديل" },
      { title: "إتاحة للجميع، بقرار معماري", copy: "الصوت والصورة والأهداف الكبيرة وضعف الشبكة وقارئ الشاشة ليست أوضاعاً، بل هي المنصّة. مبنيّة لمن يصل، لا للمستخدم الأسهل.", meta: "WCAG 2.1 AA · لهجات إقليمية · واجهة بصرية مُصوَّرة" },
      { title: "تنسيق مساعدات في الزمن الحقيقي", copy: "طبقة تنسيق حيّة توجّه الاحتياجات الموثَّقة إلى أقرب مستجيب وأكثرهم قدرة، وتزيل التكرار، وتُطلع المستفيد على ما يتحرّك فعلاً.", meta: "حالة حيّة · إزالة تكرار · توجيه المستجيبين" },
      { title: "اعتراف عالمي بين الشركاء", copy: "شبكة اعتراف مفتوحة قائمة على الموافقة — حتى تكون الهويّة الموثَّقة في غزّة هي ذاتها الهويّة الموثوقة في الخرطوم وبيروت وأيّ مكان يعمل فيه شريك مشارك.", meta: "Open API · صلاحيات تديرها كل منظمة · متعدّدة المناطق" },
    ],
  },
  how: {
    eyebrow: "كيف تعمل",
    title: "من عيّنة صوت واحدة إلى مساعدة معترَف بها — في دقائق.",
    sub: "تدفّق متأنٍّ يحفظ الكرامة، يصمد في الخيام والعيادات والوحدات المتنقّلة ومراكز الاستقبال عالية التدفّق.",
    steps: [
      { t: "التسجيل", d: "يبدأ المستفيد أو المتطوّع أو المسؤول الميداني التسجيل — حضورياً أو بالصوت أو بالإدخال المُعان. لا تُشترط القراءة." },
      { t: "التقاط الصوت والصورة والسياق", d: "تُلتقط الإشارات متعدّدة الوسائط محلياً أوّلاً: عيّنة صوت قصيرة، صورة اختيارية، تركيبة الأسرة، الأولوية، الموقع." },
      { t: "تحقّق بمساعدة الذكاء الاصطناعي", d: "تدعم النماذج مطابقة الهويّة، وفحوصات الاحتيال والتكرار، وتصنيف الهشاشة، وتسجيل الأولوية — داخل المنطقة، مع إنسان في الحلقة." },
      { t: "إنشاء ملفّ آمن", d: "تُولَّد بصمة هويّة وتُجزَّأ بحسب المنطقة. لا تغادر البيانات الشخصية حدود الموافقة التي عرّفها المستفيد." },
      { t: "اعتراف عبر الشركاء", d: "تتعرّف المنظمات والعيادات والجهات المانحة والجهات الحكومية المشاركة على الهويّة فوراً — دون امتلاك أيّ بيانات خام." },
      { t: "تتبّع المساعدة وحالة الدعم", d: "يستطيع المستفيد رؤية موقع حالته بدقّة. يرى الشركاء فقط ما يُتاح لهم بالنطاق. ويرى الممولون النتائج." },
    ],
  },
  accessibility: {
    eyebrow: "الإتاحة · بنية أساسية",
    title: "الإتاحة ليست إعداداً. هي البنية ذاتها.",
    p: "أكثر الناس حرماناً هم في الغالب من لم تُبنَ المنصّة لأجلهم. صُمِّم بنّاؤو فلسطين أوّلاً للمستخدم الذي لا يقرأ، ولا يكتب، ولا يسمع، ولا يرى، ولا يستطيع العودة غداً — ثم جُعل أنيقاً للجميع.",
    badge: "WCAG 2.1 AA في كلّ تدفّق رئيسي",
    voiceLabel: "تسجيل صوتي · نسخ مباشر",
    voiceQuoteAr: "“أنا فاطمة. أنا مع ثلاثة أطفال. خيمة في شمال غزة.”",
    voiceQuoteEn: "“I am Fatima. I am with three children. A tent in north Gaza.”",
    pills: ["تمّ التقاط البصمة الصوتية", "أفراد الأسرة: 4", "المنطقة: شمال غزّة"],
    pillReady: "الهويّة جاهزة",
    features: [
      { t: "التقاط صوتي أوّلاً", d: "نماذج للهجات الإقليمية." },
      { t: "تأكيدات بصرية", d: "مُصوَّرة، دون حاجة إلى قراءة." },
      { t: "إتاحة حركية", d: "أهداف كبيرة، إيماءات بسيطة." },
      { t: "قارئ الشاشة أوّلاً", d: "مبنية حول التدفّقات المساعِدة." },
      { t: "وعي بالشبكات الضعيفة", d: "حمولات خفيفة · تدهور لطيف على الشبكات البطيئة." },
      { t: "وضع المساعدة العائلية", d: "تسجيل مشترك لكبار السن." },
    ],
  },
  security: {
    eyebrow: "الأمان والثقة",
    title: "أمان بمعايير المؤسسات، مكتوب لمخاطر العمل الإنساني.",
    sub: "في هذا المجال، الاختراق ليس غرامة — إنّه قائمة استهداف. صُمِّم بنّاؤو فلسطين وكأنّ كلّ سجلّ فيه قد يكون مسألة حياة أو موت. لأنّه فعلاً كذلك.",
    items: [
      { t: "تشفير أثناء النقل", d: "كلّ حركة المرور عبر HTTPS · تجزئة كلمات المرور بـ Scrypt للبيانات المحفوظة." },
      { t: "قفل الحسابات وسياسة كلمات مرور قوية", d: "خمس محاولات فاشلة تُفعِّل قفلاً مدّته 15 دقيقة. عشرة أحرف على الأقل، بمزيج من الأحرف الكبيرة والصغيرة والأرقام. تغيير إجباري لكلمة المرور عند الدخول الأوّل وبعد كل إعادة تعيين من الإدارة." },
      { t: "سجلّ تدقيق غير قابل للتعديل", d: "تُسجَّل كل عمليّة دخول، وتغيير كلمة مرور، وتعديل دور، وتحديث حالة، ومراجعة شراكة، مع المُنفِّذ والوقت والبيانات الوصفيّة، لمراجعة المدقِّق." },
      { t: "صلاحيّات قائمة على الأدوار", d: "ثمانية أدوار محدّدة النطاق — مدير عام، مدير منظّمة، مسؤول ميداني، محقِّق، مُشاهد المانحين، منسِّق متطوّعين، مُتقدِّم، مدقِّق — لكلٍّ منها الحدّ الأدنى من الصلاحيّات اللازمة فقط." },
      { t: "جلسات مخزَّنة على الخادم وقصيرة العمر", d: "تُخزَّن الرموز في قاعدة البيانات بمدّة صلاحيّة 12 ساعة، يمكن للإدارة إبطالها، وترتبط بحالة حساب المستخدم." },
      { t: "بيانات مرتبطة بالموافقة", d: "لا تتدفّق البيانات الشخصيّة إلا حين يمنح المستفيد موافقته صراحةً عند التسجيل، وتُسجَّل الموافقة على ملفّ الحالة." },
      { t: "لا بيع للبيانات. أبداً.", d: "ميثاق بنّاؤو فلسطين يحظر تربيح بيانات الهويّة الإنسانية." },
    ],
    note: "خارطة الطريق: مراجعة أمنيّة مستقلّة (توافق SOC 2) واختبار اختراق بطرف ثالث، مُخطَّط لها قبل الإطلاق الإنتاجي.",
  },
  ai: {
    eyebrow: "الذكاء الاصطناعي · مدمج، لا مُلحَق",
    title: "ذكاء اصطناعي داخل كلّ تدفّق حرج — بهدوء وبمساءلة.",
    p: "لا نلهث وراء الجاذبية التوليدية. الذكاء الاصطناعي في بنّاؤو فلسطين مُقيَّد، وقابل للتدقيق، ومُتخصِّص في عمل واحد: أن يصل الإنسان المناسب إلى المساعدة المناسبة، أسرع، ودون أن يفقد كرامته.",
    pills: ["نماذج قابلة للتحقّق", "مُدرَّبة محلياً", "إنسان في الحلقة", "دورة مراجعة تحيّز"],
    statusLive: "متاح اليوم",
    statusRoadmap: "ضمن الخارطة",
    forLabel: "لـ",
    items: [
      { t: "تسجيل ميسَّر بمساعدة الذكاء", d: "تحقّق ذكيّ للحقول، وتلميحات للإلحاح، واقتراحات لأنواع الاحتياج تُرشد عمليّة التسجيل — حتّى لو كان من يملأ النموذج مُرهقاً أو محدود القراءة أو جديداً على النظام.", who: "المستفيدون · المسؤولون الميدانيّون", status: "live" as const },
      { t: "مساعدة التحقّق من الهويّة", d: "تحقّق متعدّد الوسائط يجمع الصوت والصورة وإشارات السياق لتأكيد إنسان فريد — مع مراجِع بشريّ دائماً في الحلقة. لا تخزين بيومتري صامت.", who: "المحقّقون · المنظّمات الشريكة", status: "roadmap" as const },
      { t: "كشف إشارات التكرار والاحتيال", d: "فحص مستمرّ للسجلّات المُكرَّرة والهويّات الوهميّة وأنماط الانتحال — تُعرَض على المحقّقين كإشارات للتدقيق، لا كرفض آليّ.", who: "المحقّقون · المدقّقون", status: "roadmap" as const },
      { t: "الفرز وتوجيه الدعم", d: "كلّ طلب مساعدة يُقيَّم بمحرّك قواعد شفّاف يستخدم الإلحاح والهشاشة وتكوين الأسرة. تُوجَّه القضايا إلى المستجيب الصحيح مع أسباب قابلة للتفسير مرفقة.", who: "المسؤولون الميدانيّون · المستجيبون", status: "live" as const },
      { t: "مساعدة الوصول والإتاحة", d: "التقاط يبدأ بالصوت، تأكيدات تصويريّة، وتفريغ نصّي مباشر لمن لا يستطيع الكتابة أو القراءة أو السماع أو الرؤية — لتكون الإتاحة مدخلاً، لا فكرةً مؤجَّلة.", who: "محدودو القراءة · ذوو الإعاقة · كبار السنّ", status: "roadmap" as const },
      { t: "مساعدة متعدّدة اللغات", d: "واجهة ثنائيّة اليوم (عربي + إنجليزي بدعم RTL كامل). الخارطة تتوسّع للهجات الإقليميّة وتدفّقات تصويريّة للاستجابة العابرة للحدود.", who: "المستفيدون عبر الحدود", status: "live" as const },
      { t: "رؤى تشغيليّة للمؤسّسات", d: "تحليلات تجميعيّة مقيَّدة بالموافقة: الطلب حسب المنطقة، الإنتاجيّة، منع التكرار، زمن الوصول للمساعدة — لتُخطّط المنظّمات والمموّلون والوزارات على الواقع لا الانطباع.", who: "المنظّمات · المموّلون · الحكومات", status: "roadmap" as const },
    ],
    proofTitle: "إثبات الذكاء: محرّك الفرز الحيّ",
    proofSub: "هذه ليست لقطة شاشة. إنّه نفس منطق الأولويّة الذي يُقيِّم كلّ طلب مساعدة حقيقيّ يُقدَّم على هذه المنصّة.",
    spec: {
      systemId: "RC-AIOPS",
      version: "v0.2",
      status: "جزئيّ · متاح + خارطة",
      layer: "L04 · الذكاء",
      origin: "غزّة · داخل الاستجابة",
      classification: "ذكاء إنسانيّ خاضع للمساءلة",
      labels: {
        system: "النظام",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "المنشأ",
        classification: "الموقف",
        sectionLabel: "قسم",
      },
    },
    framework: {
      eyebrow: "إطار القدرات",
      title: "تسع وظائف نظام، لا تسع ميزات.",
      sub: "كلّ قدرة هي وظيفة داخل نظام التشغيل — محدودة، مملوكة لدور بشريّ مُعرَّف، ومُصنَّفة بصدق إمّا متاحة اليوم أو ضمن الخارطة.",
    },
    flow: {
      title: "كيف يتحرّك الذكاء داخل طلب حقيقيّ.",
      sub: "الطلب يدخل النظام مرّة واحدة. طبقة الذكاء تُساعد في كلّ خطوة، لكنّ إنساناً مُسمّى يحتفظ بالسلطة حيث يهمّ. لا شيء هنا صندوق أسود.",
      stepLabel: "خطوة",
      assistLabel: "الذكاء يُساعد",
      humanLabel: "السلطة البشريّة",
      steps: [
        { t: "الالتقاط", d: "المستفيد أو المسؤول الميدانيّ يُقدِّم طلباً — كتابة، صوت، أو نموذج بمساعدة. الحقول المُهيكَلة والنصّ الحرّ يُحفظان معاً.", assist: "إرشاد النموذج · تفريغ صوتيّ · تلميحات نوع الاحتياج", human: "المستفيد / المسؤول الميدانيّ يملك المُدخَل.", status: "live" as const },
        { t: "الفهم", d: "النصّ الحرّ والصوت يُحوَّلان إلى إشارات مُهيكَلة: نوع الاحتياج، مؤشّرات الإلحاح، تكوين الأسرة، الموقع.", assist: "فهم اللغة · استخراج الحقول", human: "المحقّق يرى المُدخَل الخام وقراءة الذكاء له معاً.", status: "roadmap" as const },
        { t: "التقييم", d: "محرّك قواعد شفّاف يجمع الإشارات في درجة إلحاح / هشاشة. القواعد مرئيّة، لا أوزان مبهمة.", assist: "تقييم حتميّ مقابل قواعد منشورة", human: "المسؤول الميدانيّ يستطيع التجاوز بسبب مُسجَّل.", status: "live" as const },
        { t: "الفحص", d: "النظام يُجري فحوص التكرار والاحتيال والتناقض — تُعرَض كإشارات للتدقيق، لا كرفض آليّ.", assist: "إشارات تكرار / مخاطر مع تفسيرات", human: "المحقّق يقرّر؛ الذكاء لا يرفض.", status: "roadmap" as const },
        { t: "التوجيه", d: "تُوَلَّد توصية توجيه مقابل دليل الخدمات الحيّ — مطابقة حسب نوع الاحتياج، المحافظة، السعة، نطاق الموافقة.", assist: "توصيات مطابقة بسلاسل أسباب", human: "المستجيب يقبل أو يُعيد التوزيع أو يرفض.", status: "roadmap" as const },
        { t: "التنفيذ", d: "المستجيب البشريّ يتّخذ الإجراء: تحديد زيارة عيادة، تسليم مساعدة، تصعيد، إحالة.", assist: "تجهيز التسليم · سياق مُعبَّأ مسبقاً", human: "المستجيب مسؤول عن النتيجة.", status: "live" as const },
        { t: "التعلّم", d: "النتائج تعود إلى التحليلات التشغيليّة وضبط محرّك القواعد — قابلة للتدقيق، مُراجعة، لا تتغيّر بصمت.", assist: "تحليل أنماط تجميعيّ", human: "مراجعة حوكمة قبل شحن أيّ تغيير قواعد.", status: "roadmap" as const },
      ],
      footnote: "كلّ خطوة تكتب قيد تدقيق. اقتراحات الذكاء، تجاوزات البشر، والقرارات النهائيّة تُحفظ جنباً إلى جنب ليرى المراجعون كيف تحرّكت القضيّة فعلاً.",
    },
    oversight: {
      eyebrow: "إشراف الإنسان + الذكاء",
      title: "الذكاء يدعم الحُكم. لا يستبدل الموافقة أو الكرامة أو المساءلة.",
      sub: "هذه ليست قيماً طموحة — إنّها قيود نبني النظام مقابلها.",
      principles: [
        { t: "مراجعة بشريّة حيث يهمّ", d: "التحقّق والرفض وتوجيه الحالات الهشّة تتطلّب مراجِعاً بشريّاً مُسمّى. الذكاء يُوصي؛ لا يقرّر." },
        { t: "توصيات قابلة للتفسير", d: "كلّ درجة وكلّ توصية توجيه تُشحَن مع سلسلة الأسباب التي أنتجتها — الإشارات المستخرجة، القواعد المُطبَّقة، التجاوزات المتّخذة." },
        { t: "موافقة قبل أيّ إشارة", d: "ميزات الذكاء التي تمسّ الهويّة أو الصوت أو البيومتريا تعمل فقط تحت موافقة صريحة محدودة الوقت. الالتقاط الصامت محظور بالتصميم." },
        { t: "دورة مراجعة تحيّز", d: "قواعد التقييم وسلوك النماذج تُراجَع بإيقاع متكرّر بعدسة الإنصاف — اللغة، الجغرافيا، النوع، الإعاقة، السنّ." },
        { t: "لا تقييم مساعدات بصندوق أسود", d: "لن ننشر نماذج مبهمة كأساس لمنح أو منع المساعدة. إن كان قرار يؤثّر على الوصول، منطقه قابل للفحص." },
        { t: "كلّ شيء قابل للتدقيق", d: "كلّ اقتراح ذكاء وكلّ تجاوز بشريّ يُسجَّل بشكل غير قابل للتعديل. المراجعون والمدقّقون والشركاء يستطيعون إعادة بناء ما حدث." },
      ],
    },
    voice: {
      eyebrow: "ذكاء الصوت والإتاحة",
      title: "مدخل لمن لم يُبنَ النموذج لهم أصلاً.",
      sub: "محدودو القراءة، المكفوفون، ضعاف السمع، محدودو الحركة، المُرهَقون، أو الجدد على النظام — طبقة الذكاء تهدف لإيصال المنصّة إليهم، لا العكس.",
      capabilities: [
        { t: "التقاط يبدأ بالصوت", d: "تحدّث الطلب بالعربيّة أو الإنجليزيّة؛ النظام يُفرِّغ ويُلخِّص ويؤكّد قبل الإرسال.", status: "roadmap" as const },
        { t: "تأكيد تصويريّ", d: "تأكيد بصريّ لنوع الاحتياج والموقع لمن لا يستطيع قراءة الشاشة بثقة.", status: "roadmap" as const },
        { t: "تفريغ نصّيّ مباشر", d: "ترجمة فوريّة أثناء التدفّقات الصوتيّة ليتأكّد ضعيف السمع ممّا سمعه النظام.", status: "roadmap" as const },
        { t: "ثنائيّة اليوم، متعدّدة غداً", d: "العربيّة + الإنجليزيّة بدعم RTL كامل اليوم. الخارطة تتوسّع للهجات الإقليميّة وتدفّقات تصويريّة للاستجابة العابرة للحدود.", status: "live" as const },
        { t: "مساعدة موجَّهة", d: "تلميحات بلغة بسيطة وتفسيرات داخل النموذج حين يكون الحقل غامضاً أو الخطوة يُساء فهمها.", status: "live" as const },
        { t: "مكوّنات واعية لقارئ الشاشة", d: "النماذج والجداول والحوارات معنونة، قابلة للتركيز، ومُعلَنة — الإتاحة قيد بناء، لا لمسة تلميع.", status: "live" as const },
      ],
      note: "الإتاحة معاملة كمدخل للنظام، لا كتبويب إعدادات. إن لم يستطع مستخدم هشّ الوصول للمنصّة، فالمنصّة فشلت.",
    },
    risk: {
      eyebrow: "ذكاء المخاطر والتكرار",
      title: "اكشف المخاطر. اعرض الإشارات. لا ترفض آليّاً أبداً.",
      sub: "كشف الاحتيال والتكرار موجود لحماية من يخدمهم النظام — البشر الذين ينتظرون خلف كلّ تكرار. منطق الكشف محافظ، قابل للتفسير، ومُراجَع بشريّاً.",
      signals: [
        { t: "تسجيل مُكرَّر", d: "فحوص متقاطعة مع سجلّات قائمة باستخدام تجزئة الهويّة وتكوين الأسرة وإشارات السياق — تُعرَض لمراجعة المحقّق." },
        { t: "تناقض هويّة", d: "عدم تطابق بين الهويّة المُقدَّمة وبصمة الصوت والسجلّات السابقة يُرفع مع تحديد الحقول المتنازعة." },
        { t: "مخاطر على مستوى النمط", d: "موجات تسجيلات متشابهة من قناة أو موقع واحد تُراجَع على مستوى الشبكة، لا عقاب فرديّ." },
        { t: "نزاهة الموارد", d: "أنماط التوزيع تُفحَص مقابل ادّعاءات السعة لتعكس تقارير المموّلين الوصول الفعليّ، لا الوصول المُعلَن." },
      ],
      guardrail: "إشارات الكشف مُدخَلات لمحقّق بشريّ. النظام لا يحجب المساعدة من تلقاء نفسه — منع الخدمة قرار بشريّ، بسبب مُسجَّل، مقابل قواعد منشورة.",
    },
    ops: {
      eyebrow: "ذكاء للعمليّات، لا للمستخدمين فقط",
      title: "طبقة الذكاء تخدم أيضاً من يُديرون الاستجابة.",
      sub: "المحقّقون، عمليّات المنظّمات، المموّلون، ومنسّقو الشبكة — كلّ منهم يحصل على ذكاء بشكل دوره، محدود بما يُحاسَب عليه، ومعروض داخل سير عمله.",
      surfaces: [
        { actor: "المحقّقون", role: "طابور مراجعة الحالات", value: "يرى قراءة الذكاء بجانب المُدخَل الخام، مع إشارات المخاطر والسجلّات السابقة وسلسلة الأسباب — لا حُكماً." },
        { actor: "عمليّات المنظّمات", role: "الإنتاجيّة + الاختناقات", value: "أين تتعطّل القضايا، أين السعة غير مُستخدَمة، أين تنتهي الموافقات — ذكاء تشغيليّ، لا رسوماً للزينة." },
        { actor: "المموّلون", role: "النتائج + النزاهة", value: "كلفة لكلّ نتيجة، نسبة منع التكرار، أثر التدقيق — شفافيّة يستطيع موظّف منح التحقّق منها فعلاً." },
        { actor: "منسّقو الشبكة", role: "أنماط عابرة للمنظّمات", value: "رؤية تجميعيّة مقيَّدة بالموافقة للطلب والفجوات وإخفاقات التسليم عبر المؤسّسات المشاركة." },
      ],
    },
    analytics: {
      eyebrow: "تحليلات + ذكاء أثر",
      title: "بنية ذكاء داخل نظام التشغيل.",
      sub: "التحليلات التشغيليّة وتحليلات الأثر مبنيّة داخل النظام، لا مُلحَقة بعد — والمؤشّرات تُشحَن مع تصنيفات صدقها.",
      indicators: [
        { l: "أنماط الطلبات", d: "الطلب حسب المنطقة ونوع الاحتياج ووقت اليوم — لتخطيط السعة، لا للنشرات الصحفيّة.", status: "roadmap" as const },
        { l: "حركة الحالات", d: "الزمن من التقديم → التحقّق → التوجيه → التنفيذ، مع رفع الحالات المتوقّفة.", status: "roadmap" as const },
        { l: "اختناقات تشغيليّة", d: "أين تنتهي الموافقات، أين سعة المحقّقين قصيرة، أين يتركّز التكرار.", status: "roadmap" as const },
        { l: "مؤشّرات الشفافيّة", d: "اكتمال التدقيق، تحديث الموافقات، نسبة التجاوز — النظام يقيس انضباطه بنفسه.", status: "live" as const },
        { l: "ملخّصات الأثر", d: "نتائج تُنسَب لمستجيبين محدّدين ونطاقات موافقة، مع حفظ نسب البيانات.", status: "roadmap" as const },
        { l: "تعلّم النظام", d: "إيقاع مُراجَع لضبط محرّك القواعد وإعادة تدريب النماذج — كلّ تغيير محكوم، مُسجَّل، قابل للتراجع.", status: "roadmap" as const },
      ],
      note: "المؤشّرات المُصنَّفة حاليّاً ضمن الخارطة مُحدَّدة مقابل نفس بنية سجلّ التدقيق والموافقة التي تُشحن مع المنصّة اليوم — لتُضيء الأسطح حالما يكون الانضباط البياني تحتها قائماً.",
    },
    differentiation: {
      eyebrow: "ما هذا ليس",
      title: "تمييز مقابل رفّ الذكاء الاصطناعي.",
      sub: "طبقة الذكاء في بنّاؤو فلسطين مبنيّة لتكون مفيدة داخل استجابة إنسانيّة — ومبنيّة مقابل قائمة محدّدة من أنماط الفشل التي لن نتبنّاها.",
      notLabel: "ليس هذا",
      isLabel: "بل هذا",
      notList: [
        "روبوت محادثة مُلصَق فوق نظام لم يتغيّر.",
        "محرّك توصيات عامّ مُدرَّب على مجال شخص آخر.",
        "تقييم مساعدات بصندوق أسود بلا منطق قابل للفحص.",
        "التقاط بيومتريّ صامت أو تحليل صوتيّ بلا موافقة.",
        "رفض آليّ للحالات الهشّة.",
        "تسويق نماذج بدلاً من انضباط تشغيليّ.",
      ],
      isList: [
        "وظائف نظام محدودة، لكلّ منها مالك بشريّ مُسمّى.",
        "محرّك قواعد شفّاف لأيّ قرار يؤثّر على الوصول.",
        "ميزات ذكاء مقيَّدة بالموافقة، محدودة الوقت، قابلة للسحب.",
        "توصيات قابلة للتفسير مع سلسلة الأسباب مرفقة.",
        "اقتراحات وتجاوزات قابلة للتدقيق جنباً إلى جنب.",
        "بنود الخارطة تُشحَن فقط حين يكون سقالة الإنسان والحوكمة حقيقيّة.",
      ],
    },
    specFooter: {
      version: "RC-AIOPS · v0.2 · نشر جزئيّ",
      governance: "تُنشر قدرات الذكاء فقط حين تكون مراجعتها البشريّة وسجلّ التدقيق وسقالة الموافقة قائمة. قدرات الخارطة لن تُشحن للإنتاج حتّى تكون تلك السقالة حقيقيّة ومُراجَعة.",
      contact: "الباحثون ومراجعو الإنصاف والشركاء المؤسّسيّون: راسلونا على ai@builderspalestine.com.",
    },
  },
  dashboards: {
    eyebrow: "لوحات التحكّم · أسطح مُصمّمة لغرض",
    title: "أدوار مختلفة. حقائق مختلفة. هويّة واحدة.",
    sub: "تكشف كلّ لوحة فقط ما يحتاجه دورها فعلاً — بقرار معماري، لا برجاء سياساتي.",
    throughput: "الإنتاجية · 24 ساعة",
    dashboardSuffix: "",
    items: [
      {
        title: "لوحة المستفيد",
        subtitle: "حالة، كرامة، تحكّم",
        kpis: [
          { l: "الحالة", v: "RC-2025-10022", mono: true },
          { l: "الوضع", v: "موثّقة · موجَّهة", mono: false },
          { l: "الخطوة التالية", v: "عيادة ميدانية · 14:30", mono: false },
        ],
        bar: 72,
      },
      {
        title: "لوحة عمليات المنظمة",
        subtitle: "توجيه، طاقة، نتائج",
        kpis: [
          { l: "الحالات المفتوحة", v: "1,284", mono: false },
          { l: "متوسط زمن التحقّق", v: "0.42 ث", mono: false },
          { l: "تكرارات مَنَعها النظام", v: "−97٪", mono: false },
        ],
        bar: 48,
      },
      {
        title: "لوحة شفافية الممولين",
        subtitle: "نتائج، لا شرائح عرض",
        kpis: [
          { l: "الكلفة لكلّ نتيجة", v: "$3.41", mono: false },
          { l: "مشاريع مُموَّلة", v: "27 نشطة", mono: false },
          { l: "أثر التدقيق", v: "غير قابل للتعديل", mono: false },
        ],
        bar: 86,
      },
      {
        title: "لوحة تحليلات الأثر",
        subtitle: "أنماط، تنبّؤات، تعلّم",
        kpis: [
          { l: "الطلب — 7 أيام", v: "+12٪", mono: false },
          { l: "المنطقة الحرجة", v: "شمال غزّة", mono: false },
          { l: "متوسط زمن وصول المساعدة", v: "26 د", mono: false },
        ],
        bar: 64,
      },
    ],
  },
  scale: {
    eyebrow: "موقف هندسي",
    title: "بُنيت بصدق. مُهيَّأة للتحصين.",
    sub: "بنّاؤو فلسطين منصّة إنسانية في مرحلة مبكرة. نسرد ما هو مُنفَّذ فعلياً اليوم — لا مقاييس طموحة. كلّ ما يلي مُعزَّز بشيفرة في هذا المستودع.",
    stats: [
      { v: "8", l: "أدوار بمصفوفة صلاحيات صريحة", d: "مدير عام، مدير منظمة، مسؤول ميداني، محقّق، مُشاهد مانح، منسّق متطوّعين، متقدّم، مدقّق." },
      { v: "12س", l: "عمر جلسة قابلة للإبطال", d: "الجلسات في PostgreSQL — تُلغى عند الخروج أو تصفير كلمة المرور أو تعطيل الحساب." },
      { v: "5 / 15د", l: "سياسة قفل الحساب", d: "خمس محاولات فاشلة تُغلق الحساب خمس عشرة دقيقة؛ يُعاد بـ HTTP 423." },
      { v: "2", l: "لغتان مكتملتان من البداية للنهاية", d: "العربية (الأساسية) والإنجليزية بدعم كامل لـ RTL — في التسويق والاستقبال ولوحة التحكّم." },
    ],
    blocks: [
      { t: "أثر تدقيق صادق", d: "كلّ إجراء مميَّز يُكتب في جدول تدقيق غير قابل للتعديل — مرئيّ للمدقّقين والمدير العام." },
      { t: "عقد مُعرَّف بأنواع", d: "مواصفة OpenAPI واحدة تُغذّي تحقّق الخادم وعميل React Query — دون انحراف بين الواجهتين." },
      { t: "طبقة بيانات مُعَلَّمة", d: "جميع الاستعلامات عبر Drizzle ORM ضدّ PostgreSQL — دون أيّ SQL مُتسلسل من النصوص." },
    ],
  },
  impact: {
    eyebrow: "الأثر · ما الذي يتغيّر حين يوجد هذا",
    title: "الكلفة، والكرامة، والوقت — تتحرّك بشكل قابل للقياس.",
    sub: "أرقام من عمليات قائمة وتجارب مُهيكَلة. لن نعد بأثر لم نَرَه.",
    kpis: [
      { v: "−92٪", l: "زمن إعادة التسجيل", d: "مقارنةً بالاستقبال متعدّد المنظمات." },
      { v: "−97٪", l: "السجلات المكرّرة للمستفيدين", d: "في مناطق التشغيل التجريبية." },
      { v: "+38٪", l: "كفاءة توزيع المساعدات", d: "بين الشركاء المنسَّقين." },
      { v: "−74٪", l: "خسارة الصرف بسبب الاحتيال", d: "في التدفّقات النقدية والعينية المُشرَف عليها." },
      { v: "+100٪", l: "وضوح حالة المستفيد", d: "من أوّل التقاط حتى نتيجة مُسلَّمة." },
      { v: "≈ −60٪", l: "أعباء الورق والتنقّل التشغيلي", d: "مع توفير بيئي قابل للقياس." },
    ],
  },
  origin: {
    quote: "لم نبدأ بعرض شرائح. بدأنا في مكان كان النظام الإنساني فيه يفشل علناً في حماية من أُرسل لحمايتهم.",
    p1: "بُني بنّاؤو فلسطين في غزّة، على يد أناس شاهدوا عائلات تعيد رواية الصدمة نفسها لعشر منظمات للحصول على كيس طحين واحد. بُني لسياقٍ تَشِحّ فيه الكرامة والوقت والثقة. بُني حتى لا يتكرّر ما تعلّمناه هناك في أيّ مكان آخر، بنيوياً.",
    p2: "ما نقدّمه للعالم اليوم ليس قصّة منتَج. هو معيار التشغيل الذي تمنّينا لو وُجد قبل ذلك. ونيّتنا أن نجعله الافتراضي.",
    footnote: "غزّة · 2025 · لا تزال تعمل",
  },
  sysArch: {
    spec: {
      protocolId: "RC-SYS-ARCH",
      version: "v1.0",
      status: "معماريّة",
      layer: "L-SYSTEM · معماريّة موجَّهة للتنفيذ + خارطة طريق البيانات",
      origin: "غزّة · 31.5°ش · 34.4°ق",
      classification: "انضباط هندسيّ · لا سطح تسويقيّ",
      labels: {
        protocol: "المعماريّة",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "الأصل",
        classification: "التصنيف",
        sectionLabel: "نظام",
      },
    },
    eyebrow: "معماريّة النظام — موجَّهة للتنفيذ، مكتوبة، بلا تمثيل لُغة تقنيّ",
    title: "نظام التشغيل ليس عرض شرائح. هذه مكوّناته الفعليّة، اليوم.",
    sub: "هذه طبقة بنّاؤو فلسطين الموجَّهة للتنفيذ: ممّا تتكوّن كلّ طبقة من النظام في الكود الفعليّ، وكيف تتحرّك البيانات عبر المنصّة، وما هي مكوّنات التقنيّة فعلاً، وما هي أولويّات التنفيذ السّتّ القادمة. لا ادّعاءات إنتاجيّة تتجاوز ما يعمل بصدق. لا تكاملات مُختلَقة. كُتب لمراجع تقنيّ أوّلاً، لكنه مفهوم لكلّ من يحتاج معرفة ما إذا كانت المعماريّة جادّة.",
    layersTitle: "ممّ تتكوّن كلّ طبقة من النظام.",
    layersSub: "طبقات L00–L05 المُقدَّمة سابقًا ليست تجريدات على شريحة. كلّ منها تتكوّن من أنظمة فرعيّة محدَّدة، لكلٍّ حالتها الصادقة. يستطيع المراجع طلب الملفّ المصدريّ المقابل أو سجلّ التدقيق لأيّ صفّ موسوم Live أو MVP.",
    layersHeaders: {
      layer: "طبقة النظام",
      composition: "التكوين (الأنظمة الفرعيّة)",
      status: "الحالة",
    },
    layersStatus: { live: "حيّ", mvp: "نموذج أوّليّ", roadmap: "خارطة طريق" },
    layers: [
      { layer: "L00 · الهويّة", composition: "مخطّط الحسابات · تجزئة كلمات المرور بـ scrypt · جلسات Bearer قابلة للإلغاء من الخادم · صلاحيّات بثمانية أدوار · سياسة فصل المسؤوليّات", status: "live" as const },
      { layer: "L01 · الموافقة", composition: "تسجيل موافقة عند الإدخال · ربط بالغرض لكلّ سجلّ · مغلَّف رفض على كلّ عمليّة مُقيَّدة", status: "mvp" as const },
      { layer: "L02 · التنسيق", composition: "دليل الشركاء · التحاق شركاء بمراجعة إداريّة · دليل خدمات بتعديل ذاتيّ ضمن نطاق الشريك · فرز قائم على قواعد بمراجعة بشريّة إلزاميّة", status: "mvp" as const },
      { layer: "L03 · التدقيق", composition: "جدول سجلّ تدقيق غير قابل للتعديل · التقاط سياق الطلب · تسجيل القرار والرفض · أثر مقروء للإداريّين", status: "live" as const },
      { layer: "L04 · العمليّات", composition: "لوحات مشروطة بالأدوار · طوابير ضمن نطاق الشريك · إدارة المستخدمين · رؤية البيئة التشغيليّة", status: "mvp" as const },
      { layer: "L05 · المعيار", composition: "ورقات مواصفات منشورة (RC-* protocol IDs) · ذيل حوكمة على كلّ ورقة · عمليّة معيار مفتوحة لتغييرات الطبقات", status: "live" as const },
    ],
    dataTitle: "تقدُّم دورة حياة البيانات.",
    dataSub: "ستّ مراحل يمكن أن يمرّ بها السجلّ، من أوّل تواصل إلى الشفافيّة التجميعيّة. كلّ مرحلة موسومة بصدق. كلّ ما يتجاوز النموذج الأوّليّ هو التزام خارطة طريق ببوّابات شروط مسبقة، لا تاريخ تسليم.",
    dataStages: [
      { n: "D01", t: "الهويّة والتسجيل", d: "يُسجَّل الشخص أو المؤسَّسة بأقلّ بيانات لازمة للقرار التالي. الحقول الحسّاسة مرتبطة بالموافقة وقت الالتقاط، لا لاحقًا.", s: "live" as const },
      { n: "D02", t: "التحقّق", d: "تجري الأهليّة، أو اعتماد الشريك، أو منح الخدمة وفق معايير شفّافة قائمة على قواعد. كلّ قرار (قبول، رفض، تأجيل) يُسجَّل مع القاعدة التي أنتجته.", s: "mvp" as const },
      { n: "D03", t: "توجيه الخدمة", d: "تُوجَّه الطلبات المُتحقَّق منها إلى طابور الشريك المناسب وفق نوع الخدمة، والجغرافيا، والسعة. قواعد التوجيه قابلة للفحص؛ لا تقدير غامض.", s: "mvp" as const },
      { n: "D04", t: "التدقيق والسجلّ", d: "كلّ تحوّل حالة يُلحَق بسجلّ التدقيق: من، وماذا، ومتى، وضمن أيّ دور، وبأيّ مغلَّف موافقة. غير قابل للتعديل، مقروء للإداريّ، ضمن نطاق الشريك على القراءة.", s: "live" as const },
      { n: "D05", t: "شفافيّة تجميعيّة", d: "قراءات ضمن نطاق المموِّل تُعيد نتائج تجميعيّة دون كشف معرّفات أفراد المستفيدين. رؤية المموِّل تعيش هنا، لا داخل طبقة البيانات الشخصيّة.", s: "roadmap" as const },
      { n: "D06", t: "واجهة برمجيّة وقابليّة تشغيل بينيّ", d: "تستهلك المؤسَّسات الخارجيّة نقاط نهاية محدَّدة النطاق، ذات حدّ معدّل، ومسجَّلة تدقيقيّاً، تحت اتفاقيّات مكتوبة. لا قراءة عامّة لبيانات الأشخاص، أبدًا.", s: "roadmap" as const },
    ],
    stackTitle: "الحزمة التقنيّة — ما يعمل فعلاً.",
    stackSub: "ما هو في الإنتاج اليوم، وما هو قيد التطوير النشط، وما هو على خارطة الطريق. لا يوجد نموذج تعلّم آليّ في صنع القرار الإنتاجيّ؛ طبقة الفرز تستخدم قواعد شفّافة، لا تقديرًا غامضًا. الترجمة: سنُسمّي المكتبات التي نستخدمها، ولن نُسمّي مكتبات لا نستخدمها.",
    stackGroups: [
      {
        group: "زمن تشغيل التطبيق",
        items: [
          { name: "TypeScript · Express · Node", note: "خادم API، طبقة جلسة مُحصَّنة", state: "live" as const },
          { name: "React · Vite · TypeScript", note: "عميل ويب، تقسيم كود على مستوى المسار", state: "live" as const },
          { name: "TanStack Query · React Hook Form", note: "انضباط حالة الخادم والنماذج", state: "live" as const },
        ],
      },
      {
        group: "البيانات والتخزين",
        items: [
          { name: "PostgreSQL", note: "المخزن الأساسيّ، مصدر الحقيقة الوحيد", state: "live" as const },
          { name: "Drizzle ORM · drizzle-kit", note: "هجرات قائمة على المخطّط، استعلامات مُكتَّبة", state: "live" as const },
          { name: "جدول تدقيق غير قابل للتعديل", note: "سجلّ القرار والرفض", state: "live" as const },
        ],
      },
      {
        group: "الهويّة والأمن",
        items: [
          { name: "تجزئة كلمات المرور بـ scrypt", note: "صعب الذاكرة، ملح فريد لكلّ مستخدم", state: "live" as const },
          { name: "جلسات Bearer قابلة للإلغاء من الخادم", note: "مخزن الرموز في قاعدة البيانات، إلغاء فوريّ", state: "live" as const },
          { name: "صلاحيّات بثمانية أدوار · فصل المسؤوليّات", note: "مفروضة على الخادم، مدقَّقة", state: "live" as const },
          { name: "مراجعة أمنيّة مستقلّة من طرف ثالث", note: "شرط ما قبل المستوى الثالث", state: "roadmap" as const },
        ],
      },
      {
        group: "طبقة الذكاء",
        items: [
          { name: "تقدير فرز قائم على قواعد", note: "شفّاف، قابل للفحص، بمراجعة بشريّة إلزاميّة", state: "mvp" as const },
          { name: "سطح إدخال يبدأ بالصوت", note: "مفهوم؛ نقد T1 فقط حتى التحقّق", state: "roadmap" as const },
          { name: "تقدير تعلّم آليّ غامض على السجلّات الشخصيّة", note: "غير موجود. ليس على خارطة الطريق. مرفوض.", state: "refused" as const },
        ],
      },
    ],
    stackChip: { live: "حيّ", mvp: "نموذج أوّليّ", roadmap: "خارطة طريق", refused: "مرفوض" },
    prioritiesTitle: "أولويّات التنفيذ السّتّ القادمة، بالترتيب.",
    prioritiesSub: "مرتَّبة لتبعيّة صادقة، لا لوزن تسويقيّ. كلّ أولويّة هي أصغر خطوة موثوقة تُحرِّر التي تليها. لا تُدّعى مشحونة حتى ينتقل صفّها في مصفوفة القدرات إلى \"جاهز للتجربة\".",
    priorities: [
      { n: "P01", t: "عارض سجلّ تدقيق حيّ للإداريّين والشركاء", d: "إظهار السجلّ الإلحاقيّ القائم داخل لوحات الإداريّ والشريك. يُشغِّل RC-GOV-LEDGER §02 وسيناريو رؤية المموِّل." },
      { n: "P02", t: "مغلَّف موافقة على كلّ عمليّة مُقيَّدة", d: "ترقية التقاط الموافقة في L01 من نموذج أوّليّ إلى حيّ بربط كلّ قراءة أو كتابة عابرة للأدوار بغرض موافقتها على طبقة API." },
      { n: "P03", t: "رؤية البيئة التشغيليّة ضمن نطاق الشريك", d: "إعطاء كلّ شريك شاشة واحدة تُظهر طابوره، صفوف خدمته، طاقمه، موافقاته، وأثر تدقيقه. لا تسرّب عبر الشركاء بنيوياً." },
      { n: "P04", t: "قراءات شفافيّة تجميعيّة للمموِّلين", d: "نقل D05 من خارطة الطريق إلى نموذج أوّليّ خلف دور راعٍ بلا نطاق قراءة على مستوى الشخص. قابل للتحقّق من سجلّ التدقيق." },
      { n: "P05", t: "مراجعة أمنيّة مستقلّة + تقرير منشور", d: "شرط ما قبل T3 وفق RC-EXEC-READY. التقرير — لا الشعار — هو ما يُخرِّج المنصّة." },
      { n: "P06", t: "واجهة برمجيّة محدَّدة النطاق تحت اتفاقيّة مكتوبة", d: "افتح D06 فقط بعد أن تكون P01–P05 حيّة. ذات حدّ معدّل، مسجَّلة تدقيقيّاً، لا قراءة عامّة على مستوى الشخص، بلا استثناء." },
    ],
    ethicsTitle: "وضع ثقة البيانات — مكتوب، لا طموح.",
    ethicsSub: "هذه ليست قيمًا على ملصق. إنّها قيود تفرضها المنصّة وترفض إرخاءها تحت ضغط منتجيّ أو شراكاتيّ.",
    ethics: [
      "الخصوصيّة تُفرض بحدود الأدوار، لا بالوعود. القراءات العابرة للأدوار تتطلّب سببًا مدقَّقًا.",
      "لا نبيع، ولا نُؤجِّر، ولا نُوزّع، ولا نُشارك بيانات المتبرّعين أو المستفيدين مع شركاء تسويق. أبدًا.",
      "كلّ قدرة صنع قرار قابلة للفحص. نرفض التقدير الغامض على السجلّات الشخصيّة.",
      "مساعدة الذكاء الاصطناعيّ مقيَّدة بمراجعة بشريّة إلزاميّة على أيّ قرار يمسّ شخصًا.",
      "الرفض نتيجة من الدرجة الأولى. كلّ رفض مُسجَّل مع القاعدة التي أنتجته.",
      "الكرامة قيد التصميم، لا سطر التسويق. الأسطح التي تخرقها لا تُشحَن.",
    ],
    specFooter: {
      version: "RC-SYS-ARCH · v1.0 · معماريّة",
      governance: "هذا الموجز انضباط هندسيّ، لا سطح تسويقيّ. حالة كلّ صفّ قابلة للمراجعة مقابل المنصّة الحيّة أو ورقات المواصفات المنشورة. إن ادّعى صفّ \"حيّ\" وليس كذلك، راسلنا — هذا التصنيف الخاطئ مُسلَّم من المستوى الأوّل وفق موجز التجربة.",
      contact: "المراجعون التقنيّون الذين يطلبون تعمّقًا في المعماريّة، أو جولة ملفّ مصدريّ، أو مسوَّدة API: راسلونا على review@builderspalestine.com.",
    },
  },
  execReady: {
    spec: {
      protocolId: "RC-EXEC-READY",
      version: "v1.0",
      status: "انضباط",
      layer: "L-EXEC · نضج القدرات + عدسات أصحاب المصلحة",
      origin: "غزّة · 31.5°ش · 34.4°ق",
      classification: "انضباط تنفيذيّ · لا ادّعاء تنفيذيّ",
      labels: {
        protocol: "التنفيذ",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "الأصل",
        classification: "التصنيف",
        sectionLabel: "تنفيذ",
      },
    },
    eyebrow: "جاهزيّة التنفيذ — ما هو أساسيّ، وما هو جاهز للتجربة، وما هو مستقبليّ",
    title: "لن نُلبس الحدود بين الأساسيّ والجاهز للتجربة والمستقبليّ. هذا هو الخطّ، مكتوبًا.",
    sub: "تطرح المؤسَّسات الجادّة ثلاثة أسئلة قبل محادثة التجربة: ما الناضج اليوم، وما يمكن تشغيله داخل تجربة محدَّدة النطاق، وما مسار التوسُّع المستقبليّ. هذا الموجز يُجيب الثلاثة على صفحة واحدة. ويُقدِّم خمس قراءات قصيرة كي يستطيع مسؤول عمليّات في منظَّمة، ومموِّل، وتنفيذيّ، ومراجع تقنيّ، ومُقَيِّم مؤسَّسيّ، أن يجد كلّ منهم الأقسام التي تهمّ قراره.",
    framework: {
      title: "كيف تُقرأ جاهزيّة التنفيذ.",
      sub: "مصفوفة القدرات أدناه تستخدم محورَين: التصنيف (أساسيّ، جاهز للتجربة، مستقبليّ) ونضج التنفيذ (مفهوم، نموذج أوّليّ، جاهز للتجربة، بنية تحتيّة موسَّعة). كلّ قدرة تأخذ بطاقة واحدة في كلّ عمود — لا \"أساسيّ\" و\"مستقبليّ\" معًا، ولا \"مفهوم\" و\"موسَّع\" معًا. هذا هو الانضباط ذاته الذي يتوقّعه أيّ مراجع أمنيّ أو منح على الجانب الهندسيّ.",
    },
    matrixTitle: "مصفوفة نضج القدرات.",
    matrixSub: "اثنتا عشرة قدرة عبر نظام التشغيل، كلّ منها مرتبطة بتصنيفها الصادق وبنضج تنفيذها اليوم. كلّ ما هو موسوم \"جاهز للتجربة\" يستطيع دخول تجربة T2 أو T3 وفق RC-PILOT-BRIEF. كلّ ما هو موسوم \"مستقبليّ\" على خارطة طريق البروتوكول، ولن يُشحَن إلّا حين تكون أنظمة الموافقة والتدقيق والمراجعة البشريّة جاهزة.",
    matrixHeaders: {
      capability: "القدرة",
      classification: "التصنيف",
      maturity: "نضج التنفيذ",
      pilotFit: "ملاءمة التجربة",
    },
    classChip: { core: "أساسيّ", pilot: "جاهز للتجربة", future: "مستقبليّ" },
    maturityChip: { concept: "مفهوم", mvp: "نموذج أوّليّ", pilot: "جاهز للتجربة", scaled: "موسَّع" },
    matrixRows: [
      { cap: "صلاحيّات بثمانية أدوار مفروضة + فصل المسؤوليّات", cls: "core" as const, mat: "pilot" as const, fit: "T1 · T2 · T3" },
      { cap: "مصادقة مُحصَّنة (scrypt + جلسات Bearer قابلة للإلغاء من الخادم)", cls: "core" as const, mat: "pilot" as const, fit: "T1 · T2 · T3" },
      { cap: "سجلّ تدقيق غير قابل للتعديل (كلّ قرار، كلّ رفض)", cls: "core" as const, mat: "pilot" as const, fit: "T1 · T2 · T3" },
      { cap: "التحاق شركاء حقيقيّ بمراجعة إداريّة وسياق قرار", cls: "core" as const, mat: "pilot" as const, fit: "T1 · T2 · T3" },
      { cap: "دليل خدمات عامّ بتعديل ذاتيّ ضمن نطاق الشريك", cls: "core" as const, mat: "pilot" as const, fit: "T2 · T3" },
      { cap: "فرز شفّاف قائم على قواعد بمراجعة بشريّة إلزاميّة", cls: "pilot" as const, mat: "mvp" as const, fit: "T2 · T3 (مجموعة محدَّدة)" },
      { cap: "بوّابة الوصول للخدمات — تدفّق من خمس خطوات، ستّة مبادئ رفض", cls: "pilot" as const, mat: "mvp" as const, fit: "T2 · T3" },
      { cap: "أسطح إدخال بدء بالصوت / منخفض القراءة", cls: "pilot" as const, mat: "concept" as const, fit: "T1 نقد · T3 مجموعة" },
      { cap: "توجيه الحالات بين المؤسَّسات بموافقة محدَّدة النطاق (RC-COORD-PROTO)", cls: "future" as const, mat: "concept" as const, fit: "T1 نقد فقط" },
      { cap: "بوّابة شفافيّة المموِّلين بقراءات نتائج تجميعيّة", cls: "future" as const, mat: "concept" as const, fit: "T1 نقد فقط" },
      { cap: "تدقيق أمنيّ مستقلّ من طرف ثالث + تقرير منشور", cls: "future" as const, mat: "concept" as const, fit: "شرط ما قبل T3" },
      { cap: "نشر متعدّد المناطق مُجزَّأ", cls: "future" as const, mat: "concept" as const, fit: "ما بعد تخرّج T3" },
    ],
    progressionTitle: "تقدُّم التنفيذ — من المفهوم إلى البنية التحتيّة الموسَّعة.",
    progressionSub: "بنّاؤو فلسطين تسير وفق تقدُّم تقنيّ من أربع مراحل. المنصّة ترفض ادّعاء مرحلة لم تكتسبها، وترفض تخطّي مرحلة لتبدو أكثر نضجًا ممّا هي عليه.",
    progressionStages: [
      { n: "S0", t: "مفهوم", d: "محدَّد كتابةً كورقة بروتوكول لها رمز وإصدار وحالة وطبقة وإطار وذيل حوكمة. قابل للمراجعة اليوم.", state: "تحقّقت لكلّ ورقة منشورة." },
      { n: "S1", t: "نموذج أوّليّ", d: "أوّل سطح عامل بأصغر حلقة موثوقة من الطرف للطرف، مرتبط بأنظمة التدقيق والموافقة. قابل للاختبار داخليّاً.", state: "تحقّقت لتقدير الفرز، ولتدفّق وصول بوّابة الخدمات." },
      { n: "S2", t: "جاهز للتجربة", d: "مُحصَّن، مفروض الأدوار، مرتكز على التدقيق، وقابل للتشغيل داخل وثيقة نطاق عمل مع شريك مؤسَّسيّ. قابل للمراجعة من الخارج.", state: "تحقّقت للصلاحيّات، والمصادقة، وسجلّ التدقيق، والتحاق الشركاء، ودليل الخدمات." },
      { n: "S3", t: "بنية تحتيّة موسَّعة", d: "متعدّد المناطق، مراجَع أمنيّاً من طرف مستقلّ، قابل لقراءة الرقابة من الطرف للطرف، ومحكوم عبر عمليّة المعيار المفتوحة.", state: "خارطة طريق. لن يُدّعى إلّا حين يكون قابلاً للتحقّق من السجلّ." },
    ],
    progressionRefusals: [
      "لا نُسمّي النموذج الأوّليّ \"جاهزًا للتجربة\".",
      "لا نُسمّي الجاهز للتجربة \"موسَّعًا\".",
      "لا ندّعي تدقيقًا أمنيّاً قبل وجود تقرير مكتوب.",
      "لا ندّعي تعدُّد المناطق قبل أن يعمل نشر مُجزَّأ بالمناطق في الإنتاج.",
    ],
    lensesTitle: "عدسات أصحاب المصلحة — خمسة مسارات قراءة قصيرة.",
    lensesSub: "منصّة واحدة، خمسة مداخل صادقة. كلّ عدسة تُشير إلى الأقسام التي تهمّ ذلك صانع القرار، بترتيب يحترم وقته.",
    lenses: [
      {
        role: "منظَّمة · شريك تشغيليّ",
        question: "هل هذا مفيد عمليّاً داخل سياقنا؟",
        path: [
          { label: "معماريّة الأدوار (صلاحيّات حيّة)", anchor: "#roles" },
          { label: "بوّابة الوصول للخدمات (تدفّق 5 خطوات، مبادئ رفض)", anchor: "#access-gateway" },
          { label: "سيناريو التحاق الشريك (RC-SCENARIOS §02)", anchor: "#scenarios" },
          { label: "موجز التجربة — مستوى T2 أو T3", anchor: "#pilot" },
        ],
      },
      {
        role: "مموِّل · جهة مانحة",
        question: "ما الذي يحمي نطاقي المموَّل ويُعطيني رؤية؟",
        path: [
          { label: "سيناريو رؤية المموِّل (RC-SCENARIOS §04)", anchor: "#scenarios" },
          { label: "ثقة المموِّل (RC-GOV-LEDGER §03)", anchor: "#governance" },
          { label: "عقد الصدق (RC-REVIEWER-MAP §04)", anchor: "#reviewer-map" },
          { label: "موجز التجربة — جدول الالتزامات المتبادلة", anchor: "#pilot" },
        ],
      },
      {
        role: "تنفيذيّ · صانع قرار أعلى",
        question: "ما هذا، ولماذا يهمّ، وهل هو موثوق؟",
        path: [
          { label: "ملخّص خريطة المراجع + جدول الورقات السبع", anchor: "#reviewer-map" },
          { label: "نظرة على معماريّة النظام (L00–L05)", anchor: "#how-it-works" },
          { label: "مصفوفة ضوابط الحوكمة §02", anchor: "#governance" },
          { label: "موجز التجربة §04 قائمة فحص صانع القرار", anchor: "#pilot" },
        ],
      },
      {
        role: "مراجع تقنيّ · معماريّة / أمن",
        question: "هل المعماريّة جادّة، والوضع الأمنيّ موثوق؟",
        path: [
          { label: "مصفوفة البنية التحتيّة والمرونة (RC-INFRA-STACK)", anchor: "#infrastructure" },
          { label: "سطح ضوابط الحوكمة (RC-GOV-LEDGER §02)", anchor: "#governance" },
          { label: "مصفوفة نضج القدرات في هذه الصفحة", anchor: "#exec-ready" },
          { label: "سيناريو الحالة المُوجَّهة — آليّات المغلَّف", anchor: "#scenarios" },
        ],
      },
      {
        role: "مُقَيِّم مؤسَّسيّ · منح / لجنة",
        question: "هل هذا قابل للتمويل وجاهز لخطوة تالية منظَّمة؟",
        path: [
          { label: "عقد صدق خريطة المراجع", anchor: "#reviewer-map" },
          { label: "مصفوفة نضج القدرات في هذه الصفحة", anchor: "#exec-ready" },
          { label: "موجز التجربة — المستويات والالتزامات والخطوات التالية", anchor: "#pilot" },
          { label: "محطّات خارطة الطريق", anchor: "#roadmap" },
        ],
      },
    ],
    specFooter: {
      version: "RC-EXEC-READY · v1.0 · انضباط",
      governance: "هذا الموجز وثيقة انضباط تنفيذيّ، لا ادّعاء تنفيذ. تصنيف كلّ صفّ ومرحلة نضجه قابلان للمراجعة مقابل المنتج الحيّ أو ورقات المواصفات المنشورة. إن وجدت صفًّا مُصنَّفًا خطأً، راسلنا — هذا نوع التغذية الراجعة الذي نعدّه مُسلَّمًا من المستوى الأوّل.",
      contact: "المراجعون التقنيّون والمُقَيِّمون وأصحاب المصلحة الذين يطلبون تعمّقًا في القدرات: راسلونا على review@builderspalestine.com.",
    },
  },

  pilotValue: {
    spec: {
      protocolId: "RC-PILOT-VALUE",
      version: "v1.0",
      status: "مصفوفة",
      layer: "L-VALUE · قيمة التجربة لكلّ دور + تجميع الإطلاق + ثقة العالم الحقيقيّ",
      origin: "غزّة · 31.5°ش · 34.4°ق",
      classification: "انضباط القيمة · لا وعد بالنتائج",
      labels: {
        protocol: "القيمة",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "الأصل",
        classification: "التصنيف",
        sectionLabel: "قيمة",
      },
    },
    eyebrow: "مصفوفة قيمة التجربة — ما تُثبته التجربة فعلاً، لمن، وبأيّ دليل",
    title: "التجربة تستحقّ التشغيل فقط إن خرج كلّ دور حول الطاولة بدليل ملموس. هذا ما سيخرج به كلّ منهم.",
    sub: "معظم تجارب التقنيّة الإنسانيّة تنتهي بعرض شهادات. لن نفعل ذلك. هذا الموجز يُسمّي — لكلّ دور حول الطاولة — ما يجب أن تُثبته التجربة، وما هو الدليل من سجلّ التدقيق الذي سيُثبته، وفي أيّ حزمة يعيش، وأيّ القدرات أساس، أو ذو صلة بالتجربة، أو توسُّع. إن لم يكن صفّ أدناه قابلاً للإثبات من السجلّ الحيّ، فلن ندّعيه نتيجة تجربة.",
    valueTitle: "قيمة التجربة لكلّ دور.",
    valueSub: "خمسة صفوف، كلّ منها يُحدَّد لصانع قرار واحد حول الطاولة. كلّ \"ادّعاء قيمة\" مقترن بدليل سجلّ التدقيق الذي يُثبته — لا لأنّنا لا نثق بالشريك، بل لأنّ الدليل القابل للمراجعة هو الشيء الوحيد الذي يجعل التجربة قابلة للنشر، وقابلة للدفاع، ويستحقّ أن يحمل اسم الشريك.",
    valueHeaders: {
      role: "الدور",
      proves: "ما تُثبته التجربة لهم",
      evidence: "دليل سجلّ التدقيق",
      packages: "يعيش في",
    },
    valueRows: [
      {
        role: "المستفيد",
        proves: "أنّ طلبه شُوهد، ووُجِّه بشفافيّة، وإمّا لُبّي وإمّا رُفض بسبب — دون إعادة سرد قصّته.",
        evidence: "سجلّ إدخال واحد · قرار توجيه بالقاعدة المُطبَّقة · مغلَّف رفض حين ينطبق.",
        packages: "PKG-02 · PKG-03",
      },
      {
        role: "مُشغِّل المنظَّمة",
        proves: "أنّ طابوره ضمن نطاق الشريك، وأنّ طاقمه يعمل تحت أدوار مُسمّاة، وأنّ كلّ فعل عابر للأدوار له سبب مدقَّق.",
        evidence: "قراءات طابور مشروطة بالأدوار · أحداث فرض فصل المسؤوليّات · مغلَّفات موافقة عابرة للأدوار.",
        packages: "PKG-02 · PKG-03",
      },
      {
        role: "المُتحقِّق",
        proves: "أنّ قرارات الأهليّة جرت ضدّ قواعد شفّافة بمراجعة بشريّة إلزاميّة — لا تقدير غامض على السجلّات الشخصيّة.",
        evidence: "سجلّ قرار التحقّق مع استشهاد القاعدة · تأكيد المراجعة البشريّة لكلّ قرار.",
        packages: "PKG-02 · PKG-03",
      },
      {
        role: "الإداريّ",
        proves: "أنّ إدارة المستخدمين، والتحاق الشركاء، وتغييرات البيئة التشغيليّة قابلة للتدقيق من الطرف للطرف مع فرض فصل المسؤوليّات.",
        evidence: "سجلّ فعل الإداريّ · سياق قرار التحاق الشركاء · أثر فرق البيئة التشغيليّة.",
        packages: "PKG-02 · PKG-03 · PKG-04",
      },
      {
        role: "المموِّل · الرقابة",
        proves: "أنّ النتائج التجميعيّة مرئيّة دون كشف بيانات على مستوى الشخص — وأنّ الرفض يُعرض بنفس طريقة عرض النجاحات.",
        evidence: "قراءات تجميعيّة ضمن نطاق الراعي · تجميعات أحداث الرفض · تقرير شفافيّة فصليّ على السجلّ الحيّ.",
        packages: "PKG-04 (مقترن)",
      },
    ],
    groupsTitle: "تجميع قدرات الإطلاق — ثلاث طبقات صادقة.",
    groupsSub: "مصفوفة القدرات تُصنِّف بالفعل كلّ قدرة بالنضج. هذا التجميع لقرارات الإطلاق: أيّ القدرات تُشكِّل أرضيّة الثقة التي تعمل من اليوم الأوّل، وأيّها تجربة مُصمَّمة للتحقّق منه، وأيّها مُؤجَّلة عمدًا حتى تُكتب دروس التجربة المُستفادة.",
    groupChip: { foundation: "أساس", pilot: "ذو صلة بالتجربة", expansion: "توسُّع" },
    groups: [
      {
        key: "foundation" as const,
        n: "G01",
        label: "أساس — يعمل من اليوم الأوّل لأيّ حزمة",
        intent: "هذه القدرات ليست ما تختبره التجربة. هي أرضيّة الثقة والانضباط تحت كلّ حزمة، بما فيها PKG-01. لو لم تكن في مكانها، لرفضنا تشغيل التجربة.",
        items: [
          "صلاحيّات بثمانية أدوار مع فرض فصل المسؤوليّات",
          "مصادقة مُحصَّنة: scrypt + جلسات Bearer قابلة للإلغاء من الخادم",
          "سجلّ تدقيق غير قابل للتعديل بالتقاط القرار والرفض",
          "دليل شركاء بالتحاق مُراجَع إداريّاً",
          "أوراق مواصفات منشورة وذيل حوكمة على كلّ ادّعاء",
        ],
      },
      {
        key: "pilot" as const,
        n: "G02",
        label: "ذو صلة بالتجربة — ما تُصمَّم التجربة للتحقّق منه",
        intent: "هذه هي الأسطح التي تُمارسها التجربة على بيانات مؤسَّسيّة حقيقيّة. مهمّة التجربة أن تُثبت صمودها تحت ضغط تشغيليّ — وأن تُدوِّن أين لا تصمد.",
        items: [
          "دليل خدمات عامّ بتعديل ذاتيّ ضمن نطاق الشريك",
          "فرز شفّاف قائم على قواعد بمراجعة بشريّة إلزاميّة",
          "بوّابة الوصول للخدمات: تدفّق 5 خطوات + 6 مبادئ رفض",
          "طوابير وأثر تدقيق ورؤية بيئة تشغيليّة ضمن نطاق الشريك",
          "قراءات تجميعيّة ضمن نطاق الراعي (PKG-04 فقط، بلا نطاق على مستوى الشخص)",
        ],
      },
      {
        key: "expansion" as const,
        n: "G03",
        label: "توسُّع — مُؤجَّل عمدًا حتى تُكتب دروس التجربة",
        intent: "نرفض شحن هذه داخل التجربة الأولى، حتى لو طلب الشريك. تعتمد على دروس لا يمكن اختلاقها قبل أوّل مراجعة تجربة مغلقة، وعلى شروط مسبقة لم تُكتسب.",
        items: [
          "توجيه الحالات بين المؤسَّسات بموافقة محدَّدة النطاق (RC-COORD-PROTO)",
          "بوّابة شفافيّة المموِّلين كسطح مستقلّ",
          "إدخال يبدأ بالصوت / منخفض القراءة بحجم مجموعة",
          "نشر متعدّد المناطق مُجزَّأ",
          "مراجعة أمنيّة مستقلّة من طرف ثالث وتقرير منشور — شرط ما قبل T3",
        ],
      },
    ],
    trustTitle: "وضع الثقة والمخاطر في العالم الحقيقيّ — ما نُلزم به أنفسنا أثناء التجربة.",
    trustSub: "الرفضات التقنيّة (لا تقدير غامض، ولا إعادة بيع لقاعدة المتبرِّعين، ولا قراءات راعٍ على مستوى الشخص) موثَّقة في مكان آخر. هذا القسم يُسمّي المسؤوليّات التشغيليّة التي نقبلها *أثناء* التجربة — السلوك، لا فقط المعماريّة.",
    trustItems: [
      { t: "نتشارك مع الشريك مسؤوليّة محادثة الموافقة.", d: "صياغة لغة الموافقة، ونوافذ الاحتفاظ، ومسارات الإلغاء تُكتب مع مسؤول الحماية لدى الشريك. لا نُسلِّم سياسة عامّة ونُسمّيها موافقة." },
      { t: "نعرض الرفض للشريك، لا فقط للسجلّات.", d: "كلّ حدث رفض تُنتجه المنصّة أثناء التجربة مرئيّ في طابور الشريك مع القاعدة التي أنتجته. الرفض نتيجة من الدرجة الأولى." },
      { t: "ننشر الدروس المُستفادة حتى عند انتهاء التجربة مبكّرًا.", d: "الإغلاق المبكّر لا يمحو ما تعلّمناه. مذكّرة الإغلاق وما كنّا سنُغيّره تُنشر على القناة المعياريّة، بمستوى إخفاء الهويّة الذي يُفضِّله الشريك." },
      { t: "نُسمّي جهة التواصل المُسمّاة ونحترم نافذة الاستجابة.", d: "جهة تصعيد الحوادث المُسمّاة في الكتيّب شخص، له ساعات، وله بديل. نافذة الاستجابة المنشورة تُعامَل كالتزام، لا هدف." },
      { t: "نرفض توسيع نطاق التجربة في منتصفها بشكل يتجاوز بوّابة الإنتاج.", d: "إن أغرى زخم التجربة الشريكَ بإضافة سطح لم يكتسب صفّه في بوّابة الإنتاج، نقول لا كتابةً ونُوثِّق السبب." },
      { t: "نجعل أنفسنا قابلين للتدقيق من رقابة الشريك الخاصّة.", d: "إن كان للشريك امتثال داخليّ، أو رقابة أخلاقيّات، أو رقابة حماية المستفيدين، تحصل تلك الجهة على نفس وصول قراءة سجلّ التدقيق الذي يحصل عليه دور الإداريّ لدى الشريك." },
    ],
    specFooter: {
      version: "RC-PILOT-VALUE · v1.0 · مصفوفة",
      governance: "كلّ صفّ قيمة في §01 قابل للإثبات من سجلّ التدقيق، أو نطاق الحزمة، أو نطاق العمل الموقَّع — وإلّا لا يُدّعى. تجميع القدرات في §02 أداة قرار إطلاق، لا قائمة ميزات. وضع الثقة في §03 سلوك تشغيليّ، لا معماريّة، ينطبق أثناء كلّ تجربة بصرف النظر عن المستوى.",
      contact: "تحديد نطاق التجربة مع إرفاق مصفوفة القيمة بمحادثة نطاق العمل: pilots@builderspalestine.com. جهات الرقابة التي تطلب أنماط وصول لسجلّ التدقيق قبل التجربة: review@builderspalestine.com.",
    },
  },

  rollout: {
    spec: {
      protocolId: "RC-ROLLOUT",
      version: "v1.0",
      status: "حزمة",
      layer: "L-ROLLOUT · تخطيط الإنتاج + حزم التنفيذ",
      origin: "غزّة · 31.5°ش · 34.4°ق",
      classification: "تحزيم تنفيذيّ · لا ادّعاء نشر",
      labels: {
        protocol: "الإطلاق",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "الأصل",
        classification: "التصنيف",
        sectionLabel: "إطلاق",
      },
    },
    eyebrow: "الإطلاق وحزم التنفيذ — ما الذي سنُحدّد نطاقه معك فعلًا",
    title: "كيف يبدو الإطلاق مكتوبًا — أربع مراحل نضج، أربع حزم قابلة للتحديد، بوّابة إنتاج واحدة.",
    sub: "المؤسَّسة التي تُقيّم بنّاؤو فلسطين لارتباط حقيقيّ لا تحتاج المزيد من الرؤية. تحتاج معرفة ما الذي سيُبنى أولاً، وما الذي سيُحصَّن للإنتاج، وما الذي يقع في إطلاق متدرِّج، وأيّ محادثة خطوة تالية تناسب صلاحيّة قرارها. هذا الموجز يُجيب الأسئلة الأربعة كتابةً — ويُصرِّح بما لن يجتاز بوّابة الإنتاج عندنا اليوم.",
    ladderTitle: "سُلَّم نضج الإطلاق.",
    ladderSub: "أربع مراحل صادقة من D0 إلى D3. كلّ قدرة تُقدّمها المنصّة تقع في مرحلة واحدة بالضبط. السُّلَّم ليس قوسًا تسويقيّاً — الترقية من مرحلة إلى التي تليها تستلزم أن تكون المعايير المُسمّاة أدناه صحيحة، كتابةً، قبل أن يتغيّر أيّ ادّعاء يواجه الشريك.",
    ladderHeaders: {
      stage: "المرحلة",
      name: "الاسم",
      truth: "ما هو صحيح في هذه المرحلة",
      gate: "بوّابة الانتقال للمرحلة التالية",
    },
    ladder: [
      {
        n: "D0",
        name: "بدرجة العرض",
        truth: "السطح من الطرف للطرف قابل للتشغيل للمراجعة ببيانات بذرة وحسابات مراجعين. السلوك صادق؛ البيانات توضيحيّة.",
        gate: "مصادقة مُحصَّنة، فرض صلاحيّات، تدقيق غير قابل للتعديل، ووثيقة نطاق عمل مكتوبة.",
      },
      {
        n: "D1",
        name: "جاهز للتجربة",
        truth: "السطح يعمل تحت أدوار وتدقيق مفروضَين، على بيانات مؤسَّسيّة حقيقيّة (لا بذرة)، داخل نطاق تجربة مكتوب وفق RC-PILOT-BRIEF.",
        gate: "كتيّب تشغيل، معايير قبول من جانب الشريك، جهة تصعيد للحوادث، ومراجعة تجربة مغلقة بدروس مُستفادة منشورة.",
      },
      {
        n: "D2",
        name: "نشر تشغيليّ مبكّر",
        truth: "السطح يعمل بشكل متواصل لشريك أو أكثر كجزء من يوم عملهم. أحداث الانقطاع والرفض مُسجَّلة وقابلة للمراجعة.",
        gate: "مراجعة أمنيّة مستقلّة من طرف ثالث بتقرير منشور؛ إجراءات نسخ احتياطيّ واسترداد ومعالجة بيانات موثَّقة.",
      },
      {
        n: "D3",
        name: "موسَّع مؤسَّسيّاً",
        truth: "تشغيل متعدّد الشركاء ومتعدّد المناطق تحت المعيار المفتوح. المنصّة تُحكم بأوراق مواصفات مُصدَّرة، لا بمزوِّد.",
        gate: "الحوكمة هي البوّابة. ما بعد D3 يعني أنّ المعيار يفوقنا — بالتصميم.",
      },
    ],
    packagesTitle: "أربع حزم تنفيذ يستطيع الشريك تحديد نطاقها، اليوم.",
    packagesSub: "هذه هي التكوينات الوحيدة التي نقترحها حاليّاً للشركاء المؤسَّسيّين. كلّ منها مُحدَّدة بما هو مبنيّ فعلاً، مرتبطة بمستوى التجربة من RC-PILOT-BRIEF، وصريحة بشأن ما لا تشمله. لن نرتجل حزمة خامسة على المكالمة.",
    pkgChip: { reviewable: "قابل للمراجعة", scoped: "محدَّد النطاق", multiparty: "متعدّد الأطراف", sponsor: "راعٍ" },
    packages: [
      {
        key: "reviewable" as const,
        n: "PKG-01",
        name: "مراقبة للقراءة فقط",
        tier: "T1 · 4–6 أسابيع",
        for: "مراجعو المنح، المُقَيِّمون، لجان المسرّعات.",
        includes: [
          "حسابات مراجعين عبر الأدوار الثمانية ببيانات بذرة توضيحيّة.",
          "جولة موجَّهة عبر السيناريوهات الخمسة المنشورة.",
          "نقد مكتوب منّا، عمّا لا نستطيع فعله بعد.",
          "مذكّرة إغلاق بدروس مُستفادة منشورة علنًا.",
        ],
        excludes: [
          "بيانات مستفيدين حقيقيّة، طوابير شركاء حقيقيّة، وصول إنتاجيّ.",
          "علامة، شعار، أو إعلان شراكة من أيّ نوع.",
        ],
      },
      {
        key: "scoped" as const,
        n: "PKG-02",
        name: "تشغيل سطح واحد",
        tier: "T2 · 8–14 أسبوعًا",
        for: "منظَّمة واحدة أو شريك مؤسَّسيّ يُشغِّل سطحًا حيًّا واحدًا.",
        includes: [
          "مصادقة مُحصَّنة، صلاحيّات، تدقيق غير قابل للتعديل على السطح المختار.",
          "طابور وخدمات وأثر تدقيق ضمن نطاق الشريك.",
          "كتيّب تشغيل، تصعيد حوادث، مراجعة أسبوعيّة.",
          "مراجعة تجربة مغلقة بدروس مُستفادة منشورة علنًا.",
        ],
        excludes: [
          "توجيه حالات عبر الشركاء (RC-COORD-PROTO على خارطة الطريق).",
          "بوّابة شفافيّة المموِّلين (D05 على خارطة الطريق).",
          "أيّ ادّعاء بـ SOC 2، أو تدقيق طرف ثالث، أو وقت تشغيل بخمس تسعات.",
        ],
      },
      {
        key: "multiparty" as const,
        n: "PKG-03",
        name: "تنسيق متعدّد الشركاء",
        tier: "T3 · 12–24 أسبوعًا",
        for: "شريكان أو ثلاثة شركاء مؤسَّسيّين يُنسِّقون تحت موافقة مكتوبة.",
        includes: [
          "كلّ ما في PKG-02 لكلّ شريك.",
          "مغلَّفات موافقة محدَّدة النطاق للقراءات بين الشركاء، مدقَّقة لكلّ طلب.",
          "وثيقة بروتوكول تنسيق يتفاوض عليها كلّ الشركاء.",
          "مراجعة حوكمة فصليّة.",
        ],
        excludes: [
          "توجيه بين-مؤسَّسيّ مفتوح عبر أطراف غير موقِّعة.",
          "قراءات راعٍ تجميعيّة (تلك تنتمي لـ PKG-04).",
          "نشر متعدّد المناطق — تلك محادثة ما بعد D3.",
        ],
      },
      {
        key: "sponsor" as const,
        n: "PKG-04",
        name: "شفافيّة الراعي",
        tier: "T2 أو T3 · مقترن بـ PKG-02 / PKG-03",
        for: "مموِّل مرتبط مع شريك التشغيل تحت منحة مكتوبة.",
        includes: [
          "دور راعٍ ضمن نطاق بلا قراءة على مستوى الشخص.",
          "قراءات نتائج تجميعيّة على السجلّ الحيّ.",
          "تقرير شفافيّة فصليّ قابل للتحقّق من سجلّ التدقيق.",
          "نطاق عمل مموَّل مكتوب يُحدِّد أسئلة الراعي.",
        ],
        excludes: [
          "وصول إلى السجلّات الشخصيّة من أيّ نوع.",
          "وضع شعار على أسطح بنّاؤو فلسطين.",
          "أيّ إعادة بيع أو توزيع لقاعدة بيانات المتبرِّعين. مرفوض على مستوى المنصّة.",
        ],
      },
    ],
    productionTitle: "بوّابة الإنتاج — سبعة شروط غير قابلة للتفاوض قبل تسمية أيّ شيء \"إنتاجًا\".",
    productionSub: "بدرجة العرض والجاهز للتجربة مرحلتان صادقتان. كلمة \"إنتاج\" أقوى، ولن نستخدمها حتى يتحقّق كلّ بند أدناه، كتابةً، على سطح قابل للمراجعة من الخارج. حتى ذلك الحين، نقول الحقيقة.",
    production: [
      "اكتملت مراجعة أمنيّة مستقلّة من طرف ثالث، والتقرير متاح علنًا عند الطلب.",
      "إجراءات نسخ احتياطيّ واسترداد وتصدير بيانات موثَّقة، مُختبَرة مرّة على الأقلّ بحضور الشريك.",
      "كتيّب تشغيل بجهة تصعيد حوادث مُسمّاة والتزام منشور بزمن الاستجابة.",
      "سجلّ تدقيق غير قابل للتعديل بعارض مقروء للشريك لأيّ سجلّ ضمن نطاقه المشروع.",
      "مغلَّف موافقة مفروض على طبقة API لكلّ قراءة أو كتابة مُقيَّدة — لا تجاوز على مستوى التطبيق.",
      "أحداث الرفض تُعرض للشريك بنفس طريقة عرض النجاحات، لا تُخفى في السجلّات.",
      "نطاق عمل مكتوب يُسمّي ما سنُغيّره وما لن نُغيّره دون إعادة تفاوض.",
    ],
    tracksTitle: "المسارات الاستراتيجيّة — ستّة جمهور، ستّ خطوات تالية صادقة.",
    tracksSub: "إن كنت تقرأ هذه الصفحة بجدّ، فأنت تنتمي لأحد هذه المسارات. كلّ مسار يُسمّي الخطوة التالية الصحيحة لتلك السلطة في القرار — والخطوة الخاطئة. لن نضغط محادثة شراكة على مراجع منح، ولا نطاق تجربة على تنفيذيّ ما زال يُقيّم الأهمّيّة.",
    tracks: [
      {
        role: "مراجع منح · لجنة",
        next: "اطلب جولة مراقبة 30 دقيقة (PKG-01).",
        wrong: "لا تطلب مقترح تجربة في هذه المرحلة.",
        contact: "review@builderspalestine.com",
      },
      {
        role: "شريك تجربة · عمليّات منظَّمة",
        next: "افتح محادثة تجربة محدَّدة النطاق (PKG-02 أو PKG-03) وفق RC-PILOT-BRIEF.",
        wrong: "لا تطلب منّا البناء خارج الأسطح المنشورة — سنرفض.",
        contact: "pilots@builderspalestine.com",
      },
      {
        role: "مموِّل · مانح بسلطة منحة فعّالة",
        next: "حدِّد نطاق حزمة شفافيّة راعٍ (PKG-04) مع شريك التشغيل.",
        wrong: "لا تطلب رؤية على مستوى الشخص — مرفوض على مستوى المنصّة.",
        contact: "pilots@builderspalestine.com",
      },
      {
        role: "تنفيذيّ · صانع قرار يُقيّم الأهمّيّة",
        next: "اقرأ ملخّص خريطة المراجع ومصفوفة القدرات؛ احضر بسؤالين لمكالمة 30 دقيقة.",
        wrong: "لا تطلب منّا عرض شرائح — الصفحة هي العرض.",
        contact: "demo@builderspalestine.com",
      },
      {
        role: "مراجع تقنيّ · معماريّة / أمن",
        next: "اطلب تعمّقًا معماريّاً مقابل RC-SYS-ARCH وبوّابة الإنتاج أعلاه.",
        wrong: "لا تطلب تفاصيل خوارزميّة احتكاريّة — نُشغِّل قواعد شفّافة، لا خوارزميّات.",
        contact: "review@builderspalestine.com",
      },
      {
        role: "مُقَيِّم مؤسَّسيّ · مسرِّعة / رقابة",
        next: "اطلب مراجعة استراتيجيّة منظَّمة مقابل أوراق المواصفات المنشورة وعقد الصدق.",
        wrong: "لا تطلب التزامات تجربة موقَّعة قبل اختتام المراجعة الاستراتيجيّة.",
        contact: "review@builderspalestine.com",
      },
    ],
    specFooter: {
      version: "RC-ROLLOUT · v1.0 · حزمة",
      governance: "هذه الحزم الأربع هي التكوينات الوحيدة التي نقترحها حاليّاً. إن احتاجت مؤسَّستك شكلاً مختلفًا، سنقول ذلك في أوّل مكالمة بدلاً من ارتجال حزمة خامسة لكسب المحادثة. بوّابة الإنتاج هي بوّابة الإنتاج؛ لن نُرخيها تحت ضغط الشراكة.",
      contact: "تحديد نطاق التجربة: pilots@builderspalestine.com. المراجعات وتعمّقات المعماريّة: review@builderspalestine.com. الجولات الموجَّهة: demo@builderspalestine.com.",
    },
  },

  pilotBrief: {
    spec: {
      protocolId: "RC-PILOT-BRIEF",
      version: "v1.0",
      status: "مفتوح",
      layer: "L-PILOT · جاهزيّة مؤسَّسيّة",
      origin: "غزّة · 31.5°ش · 34.4°ق",
      classification: "موجز تجريبيّ · ارتباط منظَّم",
      labels: {
        protocol: "موجز التجربة",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "الأصل",
        classification: "التصنيف",
        sectionLabel: "التجربة",
      },
    },
    eyebrow: "جاهزيّة التجربة — مفتوحون لارتباط مؤسَّسيّ محدَّد النطاق",
    title: "بنّاؤو فلسطين منفتحة على محادثات تجريبيّة منظَّمة. هذا الموجز يُخبركم بدقّة ما يعنيه ذلك.",
    sub: "التجارب هي الطريقة التي تكتسب بها البنية التحتيّة الإنسانيّة حقّ التوسُّع. لا ندعو إلى محادثات تجربة استنادًا إلى عرض شرائح — بل استنادًا إلى مواصفة منشورة، وعمود فقريّ منتجيّ حقيقيّ، ومجموعة مكتوبة من الالتزامات المتبادلة. هذا الموجز يُحدِّد ما هي تجربة بنّاؤو فلسطين، وما المستويات الموجودة، وما نُقدِّمه، وما نطلبه من الشركاء، وكيف يستطيع صانع القرار تقييم الملاءمة في أقلّ من عشر دقائق.",
    framework: {
      title: "ما هي التجربة — وما ليست.",
      sub: "تجربة بنّاؤو فلسطين ارتباط محدَّد النطاق ومحدَّد الزمن ومكتوب مع شريك مؤسَّسيّ واحد (منظَّمة غير حكوميّة، أو وكالة أمم متّحدة، أو جهة مانحة، أو برنامج حكوميّ، أو شبكة إنسانيّة) لتشغيل جزء من نظام التشغيل في سياق حقيقيّ. التجربة ليست أبدًا تنفيذًا مجّانيًّا، ولا التزامًا بلا نطاق، ولا وسيلة لادّعاء شراكة لم تُكتب.",
    },
    isLabel: "التجربة هي",
    notLabel: "التجربة ليست",
    isList: [
      "محدَّدة النطاق — وثيقة نطاق عمل موقَّعة من الطرفين",
      "محدَّدة الزمن — بداية ومحطّات ونهاية معرَّفة",
      "صادقة — الأسطح الحيّة منشورة؛ أسطح خارطة الطريق تظلّ موسومة بوضوح",
      "قابلة للمراجعة — كلّ خطوة تُكتب في سجلّ التدقيق",
      "متبادلة — الشريك يُقدّم السياق والإشارة والتقييم؛ نحن نُقدّم المنصّة والهندسة",
      "مصمَّمة لتنتهي بشكل جيّد — إمّا تتخرَّج إلى نشر موسَّع، أو تُغلق نظيفًا بمذكّرة دروس مستفادة عامّة",
    ],
    notList: [
      "بناء مجّانيّ لمؤسَّسة واحدة",
      "علاقة مورِّد متنكّرة في زيّ شراكة",
      "إذن لادّعاء شعار لم نكتسبه",
      "دعوة لتجاوز الموافقة أو التدقيق أو المراجعة البشريّة",
      "عرض يتنكّر في زيّ إنتاج",
      "وسيلة لتخطّي ذيل الحوكمة على أيّ ورقة",
    ],
    tiersTitle: "مستويات التجربة — ما يُقدّمه كلّ منها.",
    tiersSub: "ثلاثة مستويات لتطابق الارتباط جاهزيّة الشريك الفعليّة. لن ندفع شريكًا إلى مستوى ليس جاهزًا له، ولن نقبل مستوى لا نستطيع تكريمه عمليّاً.",
    tiersHeaders: {
      tier: "المستوى",
      name: "الارتباط",
      duration: "المدّة",
      what: "ما يُقدِّمه",
      what_not: "ما لا يُقدِّمه صراحةً",
    },
    tiers: [
      {
        tier: "T1",
        name: "تجربة استرشاديّة",
        duration: "4–6 أسابيع",
        what: "ورشة مشتركة على نظام التشغيل، قراءة محدَّدة النطاق للورقات الثماني، وتغذية راجعة مكتوبة من الشريك تُشحَن في الإصدار التالي من البروتوكول.",
        what_not: "لا نشر، لا بيانات، لا تكامل حيّ، لا ادّعاء استخدام تشغيليّ.",
      },
      {
        tier: "T2",
        name: "تجربة محدَّدة النطاق",
        duration: "8–14 أسبوعًا",
        what: "سطح حيّ واحد (صلاحيّات + إدخال + تحقّق + سجلّ تدقيق) يُشغَّل لمجموعة صغيرة وحقيقيّة ضمن نطاق وموافقة مكتوبَين. النتائج تُنشَر كمذكّرة تجربة عامّة.",
        what_not: "لا نشر متعدّد المناطق، لا توجيه بين المؤسَّسات (هذا على خارطة طريق RC-COORD-PROTO)، لا ادّعاء بوّابة مموِّلين.",
      },
      {
        tier: "T3",
        name: "تجربة مدمجة",
        duration: "12–24 أسبوعًا",
        what: "نشر متعدّد الأدوار مع تسليم المدقِّق، وإدراج في دليل الشركاء، ومراجعة لسجلّ التدقيق من جهة رقابة مستقلّة، ومراجعة أمنيّة مشتركة، وقرار توسيع-أو-إغلاق مكتوب في النهاية.",
        what_not: "لا ادّعاء شهادة لا نملكها، لا SOC 2، لا ادّعاء تدقيق طرف ثالث، لا وعد وقت تشغيل خماسيّ التسعات.",
      },
    ],
    mutualTitle: "ما نُقدّمه · ما نطلبه.",
    mutualSub: "كلّ تجربة محكومة بهذا الالتزام في عمودَين. كلا العمودَين مكتوب في وثيقة الارتباط — لا يُوقّع طرف دون الآخر.",
    weBringLabel: "ما تُقدّمه بنّاؤو فلسطين",
    weAskLabel: "ما نطلبه من الشريك",
    weBring: [
      "أسطح نظام التشغيل الحيّة (الصلاحيّات، الإدخال، التحقّق، دليل الشركاء، سجلّ التدقيق) مُشغَّلة ومدعومة",
      "ثنائيّ هندسيّ من الأعين طوال مدّة التجربة",
      "مسؤول مُسمّى ومحاسَب عن الارتباط",
      "مذكّرة معالجة بيانات محدَّدة بالتجربة موقَّعة قبل كتابة أيّ بيان",
      "حالة أسبوعيّة صادقة — بما في ذلك ما لم يَعمل",
      "مذكّرة دروس مستفادة عامّة عند إغلاق التجربة",
    ],
    weAsk: [
      "راعٍ مؤسَّسيّ مُسمّى بصلاحيّة تحديد النطاق والإغلاق",
      "سياق تشغيليّ حقيقيّ — لا تنميق صندوق رمل",
      "موافقة مكتوبة للمجموعة أو الحالة الاستخداميّة",
      "تغذية راجعة صادقة (النقد هو الناتج الأساسيّ للتجربة)",
      "إذن بنشر ما نتعلّمه — مُجهَّل وفق معيار الشريك",
      "محادثة تخرّج في النهاية — توسيع، أو تمديد، أو إغلاق نظيف",
    ],
    decisionTitle: "قائمة فحص لصانع القرار — قَيِّم الملاءمة في أقلّ من عشر دقائق.",
    decisionSub: "إن كنت ضابط منح، أو مسؤول شراكات، أو راعيًا مؤسَّسيًّا تُقَيِّم فتح محادثة تجربة مع بنّاؤو فلسطين، اسلك هذه القائمة. إن كانت خمس إجابات أو أكثر بنعم، فمن المحتمل أنّ مكالمة من ثلاثين دقيقة تستحقّ وقتك.",
    decisionItems: [
      "مؤسَّستنا تعمل في سياق يُسجَّل فيه الناس مرّات عدّة عبر الخدمات ولا يمكننا تحمّل الازدواج.",
      "نحتاج حركة بيانات محدَّدة بالموافقة بين الفاعلين، لا نظام حالات بمورِّد واحد.",
      "نحتاج أن يكون رفض المساعدة حدثًا قابلاً للتدقيق، لا حجبًا صامتًا.",
      "نحتاج سجلّ تدقيق يستطيع المُشرف أو المموِّل قراءته من البداية للنهاية.",
      "نحن مستعدّون لتوقيع مذكّرة بيانات محدَّدة النطاق ووثيقة نطاق عمل للتجربة.",
      "نحن مستعدّون لنشر دروس مستفادة مُجهَّلة في النهاية.",
      "نستطيع تسمية راعٍ بصلاحيّة تحديد النطاق وإغلاق التجربة.",
      "لا نبحث عن تنفيذ مجّانيّ، أو تبادل شعارات، أو علاقة مورِّد متنكّرة في زيّ شراكة.",
    ],
    nextStepsTitle: "الخطوات التالية — ماذا يحدث بعد أن تكتبوا إلينا.",
    nextStepsSub: "لا قُمع، لا تتبّع آليّ، لا تسلسل مبيعات. المسار قصير ويُديره بشر.",
    nextSteps: [
      { n: "01", t: "تكتبون", d: "أرسلوا فقرة تُسمّي مؤسَّستكم وسياقكم والمستوى الذي يبدو مناسبًا. استخدموا pilots@builderspalestine.com." },
      { n: "02", t: "نردّ خلال يومَي عمل", d: "إن لم نكن الملاءمة الصحيحة، نقول ذلك بوضوح ونقترح من قد يكون — بما في ذلك \"استمرّوا في البناء، تحدّثوا إلينا بعد ستّة أشهر\"." },
      { n: "03", t: "مكالمة استكشافيّة من ثلاثين دقيقة", d: "في المكالمة نسير معًا بالورقات ذات الصلة، وعقد الصدق، ومستوى التجربة." },
      { n: "04", t: "موجز مكتوب، لا عرض شرائح", d: "إن أراد الطرفان الاستمرار، نُحرّر موجز تجربة من صفحة واحدة يُغطّي النطاق والمحطّات والبيانات والرقابة وخيارات الحالة النهائيّة." },
      { n: "05", t: "وقّعوا أو أُغلقوا", d: "كلا الطرفَين يوقّعان، أو كلاهما يُغلقان نظيفًا. لا حالة وسطى ولا التزام رخو." },
    ],
    specFooter: {
      version: "RC-PILOT-BRIEF · v1.0 · مفتوح",
      governance: "هذا الموجز هو الهيكل الذي ستقبل تحته بنّاؤو فلسطين أيّ تجربة. لن ندخل في محادثة تجربة تتجاوز جدول الالتزامات المتبادلة، أو مذكّرة معالجة البيانات، أو الالتزام بنشر الدروس المستفادة. إن لم يستطع الشريك العمل داخل هذا الهيكل، فسنقول ذلك في المكالمة الأولى.",
      contact: "الرعاة المؤسَّسيّون ومسؤولو الشراكات وضبّاط المنح: راسلونا على pilots@builderspalestine.com.",
    },
  },

  partner: {
    eyebrow: "اشركونا في بنّاؤو فلسطين",
    title: "للمؤسسات المستعدّة للعمل على المقياس الإنساني.",
    p: "نعمل مع المنظمات غير الحكومية، ووكالات الأمم المتحدة، والجهات المانحة، والحكومات، والشبكات الإنسانية المستعدّة للالتزام بمعيار هويّة موثَّقة تحفظ الكرامة أوّلاً. أخبرونا عن سياقكم — سنردّ خلال يومَي عمل.",
    bullets: [
      "اتصلوا مرّة واحدة بشبكة الاعتراف — لا مرّة في كلّ طارئ.",
      "اعملوا بهويّات موثَّقة وغير مكرّرة منذ اليوم الأوّل.",
      "ابنوا معنا أنماط إتاحة ولغة وثقة خاصّة بمناطقكم.",
      "شفافية بمستوى التدقيق أمام مموّليكم وهيئات الرقابة.",
    ],
    successTitle: "تمّ استلام الطلب",
    successMsg: (firstName: string) =>
      `شكراً لكم، ${firstName}. سيتواصل معكم مسؤول شراكات أوّل خلال يومَي عمل. إن كانت حالتكم عاجلة، يرجى ذكر ذلك في الرسالة الأولى.`,
    submitAnother: "إرسال طلب آخر",
    fields: {
      organization: "المنظمة",
      organizationPh: "مثال: أطبّاء بلا حدود",
      name: "اسمكم",
      namePh: "الاسم الكامل",
      email: "البريد الإلكتروني المؤسّسي",
      emailPh: "name@organization.org",
      role: "الدور",
      message: "أخبرونا باختصار عن سياقكم",
      messageHint: "المنطقة، الفئة المخدومة، مستوى الاستعجال، وما تحتاجونه من بنّاؤو فلسطين.",
      messagePh: "مثال: ننسّق المساعدات النقدية لـ 40,000 أسرة نازحة في محافظتين، ونحتاج هويّات موثَّقة وغير مكرّرة لدورة الصرف القادمة.",
    },
    roleOptions: {
      ngo: "منظمة غير حكومية / إنسانية",
      un: "وكالة أممية / متعدّدة الأطراف",
      donor: "جهة مانحة / مموّل",
      gov: "حكومة / صنع قرار",
      volunteer: "شبكة تطوّع",
      research: "بحثيّة / مؤسّسيّة",
    },
    errorRequired: "يرجى استكمال الحقول المطلوبة حتى نستطيع الوصول إليكم.",
    errorEmail: "يرجى إدخال بريد إلكتروني مؤسّسي صالح.",
    consent: "بإرسال النموذج، توافقون على تواصل فريق شراكات بنّاؤو فلسطين معكم. لا نشارك بياناتكم ولا نبيعها.",
    submit: "طلب شراكة",
  },

  heroTicker: {
    label: "نشاط الشبكة الحيّ",
    events: [
      { id: "RC-2025-10847", action: "موثَّقة · موجَّهة إلى عيادة ميدانية", time: "قبل 2 ث" },
      { id: "RC-2025-10846", action: "اعترفت بها وكالة شريكة · صُرف الدعم النقدي", time: "قبل 12 ث" },
      { id: "RC-2025-10845", action: "تجديد موافقة · إخطار 4 شركاء", time: "قبل 31 ث" },
      { id: "RC-2025-10844", action: "ربط الأسرة · منع تكرار", time: "قبل 58 ث" },
    ],
  },
  heroJourneyCta: "اطّلع على نموذج التشغيل",

  osStrip: {
    eyebrow: "نظام التشغيل الإنساني · تنقّل عبر الطبقات",
    title: "خمس طبقات تشغيل. نظام سياديّ واحد.",
    layers: [
      { id: "identity", label: "الهويّة", desc: "ملفّ سياديّ يُسجَّل مرّةً واحدة.", status: "live" as const },
      { id: "trust", label: "الثقة", desc: "موافقة، تدقيق، اعتراف مُحصَّن.", status: "live" as const },
      { id: "access", label: "الوصول", desc: "أسطح عامّة يستخدمها المستفيدون فعلاً.", status: "live" as const },
      { id: "intelligence", label: "الذكاء", desc: "ميزات ذكاء حيّة (فرز، لغة، تحقّق). طبقة الذكاء الكاملة ضمن الخارطة.", status: "roadmap" as const },
      { id: "coordination", label: "التنسيق", desc: "توجيه عابر للشركاء بأسلوب سويفت.", status: "roadmap" as const },
    ],
  },

  journey: {
    eyebrow: "الدليل، في حركة واحدة",
    title: "تسجيل واحد. مؤسسات متعدّدة. صفر إعادة إدخال.",
    sub: "شاهد هويّة واحدة موثَّقة وهي تتنقّل عبر شبكة الاعتراف في الزمن الحقيقي — دون أن تتعرّض البيانات الشخصية الخام بين الشركاء أبداً.",
    identityLabel: "هويّة إنسانية موثَّقة",
    identityName: "أحمد أشرف · RC-2025-10022",
    captured: "تمّ التقاط الصوت والصورة · داخل المنطقة",
    signed: "توقيع بصمة الهويّة",
    scoped: "تعريف نطاقات الموافقة",
    broadcast: "بثّ إلى الشبكة",
    recognized: "معترف بها",
    scopeLabel: "النطاق المرئي",
    actionLabel: "الإجراء المتّخذ",
    partners: [
      { name: "بعثة منظمة الصحّة العالمية", role: "الترصّد الصحّي", scope: "إشارة هشاشة · المنطقة", action: "تمّ تصنيف الأولوية" },
      { name: "وكالة إغاثة شريكة", role: "المساعدات النقدية", scope: "حجم الأسرة · المنطقة", action: "اعتماد الدورة" },
      { name: "عيادة ميدانية — شمال غزّة", role: "الرعاية الطبية", scope: "تاريخ مرتبط بالموافقة", action: "موعد 14:30" },
      { name: "منظمة إغاثة محلية", role: "طرود غذائية", scope: "الأسرة · نطاق العنوان", action: "الطرد في القائمة" },
      { name: "تحالف الجهات المانحة", role: "تدقيق النتائج", scope: "أثر مجهّل فقط", action: "تأكيد النتيجة" },
      { name: "شبكة المتطوّعين", role: "التسليم النهائي", scope: "نافذة العنوان فقط", action: "تأكيد المسار" },
    ],
    footer: "كلّ وصول مرتبط بالموافقة · كلّ إجراء مُسجَّل للتدقيق · صفر بيانات خام تُتبادل بين الشركاء.",
  },

  readiness: {
    eyebrow: "جاهزية النشر العالمي",
    title: "جاهزة للعمل حيث تقع الأزمة التالية.",
    sub: "كلّ إشارة يحتاج مراجع المشتريات أو الأمان أو الامتثال أن يفحصها في أقلّ من ستّين ثانية.",
    items: [
      { t: "واجهة مُعرَّفة بأنواع", d: "مواصفة OpenAPI · جلسات Bearer · قابلة للإبطال من الخادم" },
      { t: "مصادقة مُحصَّنة", d: "تجزئة Scrypt · جلسات 12 ساعة في DB · قفل بعد 5 محاولات" },
      { t: "موقف الخصوصية", d: "استقبال بالموافقة · دون مُتتبّعات خارجية · دون بيع بيانات" },
      { t: "خارطة الامتثال", d: "غير حاصلة بعد على شهادات — التوجّه نحو SOC 2 / ISO 27001 بعد النشر الإنتاجي" },
      { t: "قابلية التدقيق", d: "سجلّ تدقيق غير قابل للتعديل لأدوار المدقّق والمدير العام" },
      { t: "الإتاحة", d: "هدف WCAG 2.1 AA · HTML دلالي · تنقّل بلوحة المفاتيح أوّلاً" },
      { t: "تعدّد اللغات", d: "أكثر من 12 لغة ولهجة · تدفّقات بصرية" },
      { t: "وعي بالشبكات الضعيفة", d: "حمولات خفيفة · تدهور لطيف على الشبكات البطيئة" },
    ],
  },

  pathways: {
    eyebrow: "مسارات للشركاء المؤسّسيين",
    title: "أربع طرق تنضمّ بها المؤسسات إلى معيار الاعتراف.",
    sub: "اختاروا المسار الأقرب لتفويضكم. نلتقي بكم بالملفّ التكاملي والضوابط والتقارير التي تتطلّبها حوكمتكم.",
    items: [
      { tag: "01 / المنظمات وشركاء الإغاثة", title: "أوقفوا إعادة بناء الاستقبال في كلّ طارئ.", copy: "اتصلوا مرّة واحدة بشبكة الاعتراف. اعملوا بهويّات موثَّقة وغير مكرّرة منذ اليوم الأوّل من الاستجابة التالية.", cta: "ابدأوا كمشغّل إغاثة" },
      { tag: "02 / الأمم المتحدة والوكالات متعدّدة الأطراف", title: "طبقة هويّة محايدة قائمة على الموافقة.", copy: "موزّعة، مُجزّأة بالمناطق، دون عهدة بيانات مركزية. مبنيّة لمعايير مواثيقكم وفِرَقكم القُطرية.", cta: "ناقشوا تجربة متعدّدة الأطراف" },
      { tag: "03 / الجهات المانحة والممولون", title: "نتائج قابلة للتدقيق، لا شرائح عرض.", copy: "تقارير الكلفة لكلّ نتيجة، آثار غير قابلة للتعديل، وتأكيد التسليم — دون امتلاك أيّ بيانات خام للمستفيدين لديكم.", cta: "اطّلعوا على عرض الممولين" },
      { tag: "04 / الحكومات وصنّاع القرار", title: "بنية إنسانية تحتية صديقة للسيادة.", copy: "إقامة إقليمية، ضوابط قضائية، ومعيار مفتوح يمكنكم المشاركة في حوكمته. بلا قفل مورّد. بلا استخراج بيانات.", cta: "افتحوا حواراً حكومياً" },
    ],
  },

  whyNow: {
    eyebrow: "لماذا الآن",
    title: "النظام الإنساني كان ينتظر هذه الطبقة.",
    cols: [
      { k: "01", t: "لماذا هذا جديد", d: "ليست قاعدة بيانات أخرى. ليس تطبيقاً آخر. طبقة هويّة قائمة على الموافقة، يتعرّف عليها الميدان والمؤسسات والممولون — بقرار معماري، لا بمذكّرة تفاهم." },
      { k: "02", t: "لماذا هذا يهمّ الآن", d: "ميزانيات المساعدات تضيق، والنزوح يتصاعد. كلفة عمل الهويّة المكرّر والمشتّت لم تعد مقبولة لأحد في السلسلة — لا للمستفيدين ولا للمشغّلين ولا للممولين." },
      { k: "03", t: "لماذا يمكن أن يتوسّع", d: "أصعب اختبار — غزّة — هو حيث بُني. كلّ سياق نشر آخر هو، بحكم التعريف، أسهل. المعيار قابل للتنقّل بحكم تصميمه." },
    ],
  },

  differentiation: {
    eyebrow: "وضوح الفئة",
    title: "بنّاؤو فلسطين ليست موقع تبرّعات، ولا نموذج تبرّع، ولا أداة إدارة حالات عامّة.",
    sub: "اليوم: منصّة حالات إنسانيّة مُحصَّنة بـ RBAC حقيقي وتدقيق حقيقي وفرز حقيقي واستقبال حقيقي — بُنيت في غزّة، في الإنتاج. غداً: النسيج الواصل بين الناس في الأزمات والمؤسسات التي تحاول الوصول إليهم.",
    notLabel: "ليست",
    isLabel: "ما هي اليوم",
    disclosure: "صياغة صادقة: هذه البطاقة تصف قدرات تعمل في الإنتاج اليوم. الاعتراف العابر للمنظّمات والاتحاد الفيدرالي ضمن الخارطة، ولم يُشحَنا بعد.",
    items: [
      { not: "موقع جمعيّة خيريّة يطلب الانتباه", is: "منصّة حيّة باستقبال طلبات حقيقي وتقييم فرز خادمي وأثر تدقيق غير قابل للتعديل خلف كلّ إجراء." },
      { not: "نموذج تبرّعات يوجّه المال نحو شعار", is: "سير عمل حالات مرتبط بمربّع موافقة، مع توثيق مُحصَّن وقفل تسجيل الدخول وجلسات قابلة للإبطال 12 ساعة." },
      { not: "أداة عامّة لإدارة الحالات", is: "نظام حالات إنساني ثنائي اللغة بـ RBAC لـ 8 أدوار، ولوحات لكلّ دور، ومحرّك فرز مدمج — العربيّة افتراضيّة بدعم RTL كامل." },
      { not: "قاعدة بيانات بيومتريّة أخرى", is: "مربّع موافقة عند الاستقبال اليوم؛ رموز موافقة نطاقيّة وتوجيه عابر للمنظّمات ضمن الخارطة المنشورة." },
    ],
  },

  trustLayer: {
    eyebrow: "طبقة الثقة الإنسانيّة العالميّة",
    title: "الثقة ليست شعاراً. إنّها حُزمة — ونحن نشحنها كذلك.",
    sub: "طبقة الثقة في بنّاؤو فلسطين هي الجزء الذي يُشحَن أوّلاً — معظمها يعمل فعلاً في الإنتاج. ستّة آليات ملموسة تُحوّل الاعتراف الإنساني إلى ما يمكن لمؤسّسة أن تعتمد عليه. كلّ آلية مُصنَّفة بصدق: متاح أو ضمن الخارطة.",
    items: [
      { t: "هويّة واحدة داخل النشر (اليوم)", d: "داخل نشر بنّاؤو فلسطين اليوم، تُلتقَط هويّة المستفيد وموافقته وتاريخ حالته مرّةً واحدة ولا تتكرّر داخل المنصّة. إعادة الاستخدام العابرة للمنظّمات بين شركاء مستقلّين هي المرحلة الثانية من بروتوكول سويفت.", status: "live" as const },
      { t: "وصول قائم على الموافقة", d: "تتدفّق البيانات الشخصيّة فقط حين يمنح المستفيد موافقةً صريحة عند الاستقبال. تُسجَّل الموافقة على الحالة وقابلة لإعادة الفحص في كلّ قراءة.", status: "live" as const },
      { t: "تفاعلات قابلة للتدقيق", d: "كلّ إجراء صلاحية — تسجيل دخول، تغيير دور، تحديث حالة، إعادة تعيين كلمة سرّ، مراجعة شراكة — يُكتب في سجلّ تدقيق غير قابل للتعديل، ظاهر للمدقّقين والمدراء العامّين.", status: "live" as const },
      { t: "اعتراف مؤسّسي أكثر أماناً", d: "ثمانية أدوار مُصنَّفة، جلسات قابلة للإبطال 12 ساعة، قفل الحساب بعد خمس محاولات فاشلة. تثق المؤسّسات بالاعتراف لأنّ سطح الوصول مُحصَّن بالعمارة، لا بالسياسة.", status: "live" as const },
      { t: "تقليل التكرار", d: "منع التكرار العابر للشركاء وإشارات مطابقة الهويّة لمنع تسجيل العائلة نفسها سبع مرّات عبر سبع منظّمات. المرحلة الثانية من بروتوكول سويفت.", status: "roadmap" as const },
      { t: "كرامة بيانات محميّة", d: "ميثاق بنّاؤو فلسطين يحظر تحقيق دخل من بيانات الهويّة الإنسانيّة. صُمّمت المنصّة بحيث لا تستطيع، بحكم العمارة، بيع ما لا تُمركزه أصلاً.", status: "live" as const },
    ],
    statusLive: "متاح",
    statusRoadmap: "ضمن الخارطة",
    note: "الثقة هي اعتراف يصمد أمام تدقيق، وانتقال موظّفين، وتغيير مزوّد — لا شعار على شريحة عرض.",
  },

  osMap: {
    eyebrow: "نموذج التشغيل · العمارة في لمحة",
    title: "كيف يعمل نظام التشغيل الإنساني فعلاً.",
    sub: "المستفيدون في جهة. المؤسّسات في جهة. قلب ثقة سياديّ في الوسط. ذكاء اصطناعي وأتمتة منسوجان عبر كلّ تدفّق. أسطح خدمات عامّة في الواجهة. هذا نموذج التشغيل الذي يُشحَن على مراحل — كلّ مسار أدناه مُصنَّف «متاح» أو «ضمن الخارطة» لترى تماماً أين يقف النظام اليوم.",
    surfacesLabel: "أسطح الخدمات العامّة (متاحة اليوم)",
    surfaces: ["طلب مساعدة", "تتبّع الحالة", "دليل الخدمات", "استقبال الشركاء"],
    automationLabel: "الذكاء الاصطناعي والأتمتة منسوجان عبر كلّ طبقة",
    automation: ["تقييم الفرز (متاح)", "تحقّق الحقول (متاح)", "واجهة ثنائيّة اللغة (متاح)", "مطابقة هويّة (خارطة)", "إشارات تكرار (خارطة)", "تنبّؤ بالطلب (خارطة)"],
    beneficiary: {
      title: "جهة المستفيد",
      stages: [
        { t: "الاستقبال", d: "صوت أو صورة أو التقاط مُعان — لا حاجة لمعرفة القراءة.", live: true },
        { t: "التحقّق", d: "إشارات متعدّدة الوسائط تؤكّد إنساناً فريداً، بمراجع في الحلقة.", live: false },
        { t: "الموافقة", d: "موافقة نطاقيّة تُسجَّل عند الاستقبال — قابلة لإعادة الفحص في كلّ قراءة.", live: true },
      ],
    },
    core: {
      title: "قلب الثقة السياديّ",
      sub: "Hash الهويّة · سجلّ التدقيق · RBAC",
      bullets: [
        "سجلّ تدقيق غير قابل للتعديل",
        "مصفوفة RBAC لـ 8 أدوار",
        "جلسات قابلة للإبطال 12 ساعة",
        "تدفّقات بيانات مقيَّدة بالموافقة",
      ],
    },
    institution: {
      title: "جهة المؤسّسة",
      stages: [
        { t: "الاعتراف", d: "الهويّة الموثَّقة يُعترف بها عبر شبكة الشركاء — لا تُحفظ في صورة خام.", live: false },
        { t: "التوجيه", d: "تُوجَّه الحالات إلى المستجيب الأقدر عبر مغلَّف سويفت.", live: false },
        { t: "التصرّف", d: "كلّ مؤسّسة ترى فقط النطاق الذي مُنح لها. اللوحات لكلّ دور تعمل اليوم.", live: true },
      ],
    },
    arrowL: "مغلَّف الموافقة",
    arrowR: "وصول نطاقيّ · إشعار تدقيق",
    note: "المسارات المشحونة اليوم مُصنَّفة «متاح». المسارات ضمن الخارطة مُصنَّفة وفقاً لذلك. لا شيء على هذه الخريطة زخرفيّ — كلّ صندوق يعكس كوداً في هذا المستودع أو محطّة منشورة في الخارطة.",
  },

  hos: {
    eyebrow: "نظام التشغيل الإنساني",
    title: "ست طبقات. الطبقات الأربع السفليّة تعمل اليوم. الطبقتان العلويّتان ضمن الخارطة المنشورة.",
    sub: "كلّ طبقة تؤدّي عملاً واحداً بإتقان. نُصنِّف كلّ طبقة بحالتها الصادقة — ما شُحن، وما زال أمامنا. لا نُسوّق طبقة فوق طبقة لم تُصبح تشغيليّة بعد.",
    statusLive: "متاح",
    statusRoadmap: "ضمن الخارطة",
    layers: [
      { name: "الذكاء", role: "ضمن الخارطة: إشارات مطابقة الهويّة وتنبّؤ الطلب. اليوم: تقييم فرز خادمي يعمل على كلّ طلب مساعدة، بقواعد شفّافة.", tags: ["محرّك فرز (متاح)", "مطابقة هويّة (خارطة)", "تنبّؤ بالطلب (خارطة)"], status: "roadmap" as const },
      { name: "الأتمتة", role: "ضمن الخارطة: قواعد توجيه عابرة للشركاء، منع تكرار، وسجلّ موافقة. اليوم: تقييم خادمي وسير عمل تكليف داخل نشر واحد.", tags: ["توجيه الحالات (خارطة)", "منع التكرار (خارطة)", "سجلّ الموافقة (خارطة)"], status: "roadmap" as const },
      { name: "المؤسّسة", role: "ثمانية أسطح أدوار مُصنَّفة — مدير، مسؤول، محقّق، مدقّق، مانح، منسّق، متقدّم، شريك — مقيَّدة بـ RBAC حقيقي. اللوحات لكلّ دور تعمل في الإنتاج.", tags: ["8 أدوار RBAC", "لوحات لكلّ دور", "سطح المدقّق"], status: "live" as const },
      { name: "الوصول إلى الخدمة", role: "الأسطح العامّة — طلب مساعدة، تتبّع حالة، استقبال شراكة — تعمل في الإنتاج اليوم وتكتب في نفس مخزن الحالات المُدقَّق.", tags: ["طلب المساعدة", "تتبّع الحالة", "استقبال الشركاء"], status: "live" as const },
      { name: "الثقة", role: "أثر تدقيق غير قابل للتعديل على كلّ إجراء صلاحية، توثيق مُحصَّن بقفل تسجيل الدخول، وجلسات قابلة للإبطال 12 ساعة. تعمل في الإنتاج اليوم.", tags: ["تدقيق غير قابل للتعديل", "قفل تسجيل الدخول", "جلسات 12 ساعة"], status: "live" as const },
      { name: "الهويّة", role: "اليوم: هويّة حالة لمستأجر واحد بموافقة صريحة عند الاستقبال — متاح في الإنتاج. ضمن الخارطة: هويّة مُشفَّرة بـ hash ومُجزَّأة بالمنطقة، يحملها المستفيد بين المؤسّسات المشاركة.", tags: ["هويّة الحالة (متاح)", "موافقة عند الاستقبال (متاح)", "اتحاد بـ Hash (خارطة)"], status: "live" as const },
    ],
    note: "تُشحن الطبقات بالترتيب. متاح = يعمل في الإنتاج اليوم. ضمن الخارطة = خطوات تالية منشورة دون نشر ميداني بعد.",
  },

  swift: {
    eyebrow: "سويفت الإنسانيّ — طبقة التنسيق (L05)",
    title: "بروتوكول توجيه ثقة للمؤسّسات الإنسانيّة.",
    sub: "للبنوك سويفت لنقل الأموال بأمان بين مؤسّسات لا تعرف بعضها. لا يوجد للاستجابة الإنسانيّة ما يعادله — لذلك تُسجَّل العائلة نفسها سبع مرّات لدى سبع منظّمات، وتُبنى الموافقة من الصفر في كلّ خطوة، وتضيع استمراريّة الرعاية في الفجوة بين الجهات. تصمّم بنّاؤو فلسطين البروتوكول الذي يُحرّك الهويّة والموافقة وسياق الحالة بين المؤسّسات دون أن تُمركَز بيانات المستفيدين الخام.",
    statusBadge: "المرحلة الأولى (الدليل الموثَّق) مباشرة · توجيه المغلَّفات ضمن الخارطة",
    analogy: {
      quote: "تحريك الهويّة والموافقة وسياق الحالة — لا البيانات الخام للمستفيدين — بين مؤسّسات لا تعرف بعضها.",
      attribution: "طبقة التنسيق في بنّاؤو فلسطين · القصد التصميميّ",
    },
    differentiation: {
      title: "ما هو سويفت الإنسانيّ — وما ليس به.",
      sub: "طبقات التنسيق سهلة الادّعاء صعبة الشحن. نُسمّي ما ليس هو، ليُؤخذ ما هو على محمل الجدّ.",
      notLabel: "ليس هذا",
      isLabel: "بل هذا",
      notList: [
        "ليس زرّ إحالة بسيط بين منظّمتين",
        "ليس سير عمل CRM عاديّاً مع صندوق وارد مشترك",
        "ليس نموذج استقبال يُرسل بريداً للشركاء",
        "ليس شارة 'تكامل' تسويقيّة بلا بروتوكول خلفها",
        "ليس مستودع بيانات مركزيّاً يُجمِّع سجلّات المستفيدين",
      ],
      isList: [
        "بل مغلَّف رسالة موقَّع يُمرَّر بين المؤسّسات",
        "بل بروتوكول توجيه مقيَّد بالموافقة — كلّ خطوة تتطلّب نطاقاً صريحاً",
        "بل سجلّ تسليم غير قابل للتعديل، يظهر للمدقّقين والرقابة",
        "بل طبقة اعتراف نطاقيّة — المستلِم يرى فقط ما مُنح له",
        "بل طبقة تنسيق داخل نظام التشغيل الإنسانيّ، لا ميزة منتج",
      ],
    },
    flow: {
      title: "تدفّق البروتوكول — كيف تتحرّك حالة واحدة عبر الشبكة",
      sub: "كلّ خطوة مقيَّدة بالموافقة، وتُكتَب في سجلّ تدقيق غير قابل للتعديل قبل أن تنطلق الخطوة التالية. الخطوات المباشرة تعمل في الإنتاج اليوم؛ خطوات التوجيه تصف بروتوكول المرحلة الثانية.",
      steps: [
        { t: "التسجيل", d: "يُسجِّل المستفيد حالة واحدة لدى المنظّمة المصدر بموافقة نطاقيّة صريحة عند الاستقبال.", phase: "live" as const },
        { t: "التحقّق", d: "يُتحقَّق من الهويّة مرّة واحدة بمراجِع بشريّ في الحلقة. الحالة المُتحقَّق منها هي السجلّ المعتمد.", phase: "live" as const },
        { t: "مغلَّف الموافقة", d: "يُؤلَّف مغلَّف موقَّع: Hash الهويّة + النطاق + نوع الحاجة + السبب. السجلّ الخام لا يغادر المصدر.", phase: "phase2" as const },
        { t: "توجيه الاعتراف", d: "يُوجَّه المغلَّف إلى المؤسّسة المستلِمة الأقدر ضمن النطاق الممنوح.", phase: "phase2" as const },
        { t: "التسليم المؤسّسيّ", d: "تستلم المؤسّسة المقصودة نطاقها فقط، وتتصرّف على الحالة وفق الموافقة الممنوحة.", phase: "phase2" as const },
        { t: "الوصول إلى الخدمة", d: "يحصل المستفيد على الخدمة من المؤسّسة المقصودة دون إعادة تسجيل أو إعادة إثبات هويّة.", phase: "phase2" as const },
        { t: "الرقابة والتتبّع", d: "كلّ خطوة تُكتَب في السجلّ غير القابل للتعديل. المستفيد يتتبّع الحالة؛ المدقّقون يرون السلسلة من الطرف للطرف.", phase: "live" as const },
      ],
      liveLabel: "متاح اليوم",
      phase2Label: "بروتوكول المرحلة 2",
    },
    handoff: {
      title: "التسليم المؤسّسيّ — مَن يتصرّف على أيّ نطاق.",
      sub: "كلّ فاعل يرى فقط الشريحة من السياق التي تسمح بها موافقته ودوره. لا أحد يُعيد تركيب السجلّ الكامل للمستفيد.",
      lanes: [
        { actor: "المنظّمة المصدر", role: "تلتقط الحالة، تأخذ الموافقة النطاقيّة، تُؤلِّف المغلَّف.", scope: "الحالة الكاملة · مستأجر واحد · مقيَّدة بالموافقة" },
        { actor: "شبكة الاعتراف", role: "تُوجِّه المغلَّفات إلى المستلِم الأقدر ضمن النطاق. لا تحمل حمولة — بيانات توجيه فقط.", scope: "بيانات توجيه فقط · لا محتوى سريريّ" },
        { actor: "المؤسّسة المقصودة", role: "تستلم المغلَّف ضمن النطاق الممنوح وتتصرّف فيه. لا تستطيع قراءة نطاقات لم تُمنح لها.", scope: "النطاق الممنوح فقط · مقيَّد بالمستلِم" },
        { actor: "المدقّق والرقابة", role: "يقرأ سلسلة السجلّ غير القابل للتعديل من خطوات ونطاقات وأوقات. لا يقرأ المحتوى السريريّ ما لم يُمنح.", scope: "سلسلة التدقيق · مقيَّدة بالسجلّ" },
      ],
      footnote: "المنظّمات غير الحكوميّة، المنظّمات المحلّيّة، الممولون، المحقّقون، المديرون، والأنظمة العامّة المستقبليّة تشارك جميعها كفاعلين نطاقيّين — لا كقرّاء للكلّ.",
      scopeLabel: "النطاق",
    },
    consent: {
      title: "الموافقة والاستمراريّة — عقد الثقة.",
      sub: "استمراريّة الخدمة لا ينبغي أن تتطلّب إعادة كشف. الاعتراف بين المؤسّسات لا ينبغي أن يتطلّب قاعدة بيانات مركزيّة لبشر.",
      principles: [
        { t: "مغلَّف رسالة موحَّد", d: "Hash هويّة + موافقة نطاقيّة + نوع حاجة + سبب — حزمة موجزة موقَّعة يستطيع كلّ شريك قراءتها." },
        { t: "مقيَّد بالموافقة افتراضياً", d: "لا يُوجَّه أيّ مغلَّف دون موافقة صريحة من المستفيد على النطاق الذي يحمله. الموافقة قابلة للسحب، محدودة بالوقت، ومُعاد فحصها على كلّ قراءة." },
        { t: "كلّ خطوة موثَّقة في التدقيق", d: "المصدر، المقصد، النطاق، والوقت تُسجَّل في سجلّ غير قابل للتعديل قبل أن تراها المؤسّسة المستلِمة." },
        { t: "المستلِم يرى نطاقه فقط", d: "العيادة ترى السياق الطبّي. المانح يرى النتيجة فقط. السجلّ الخام لا يُجمَع خارج حدود الموافقة." },
        { t: "مشاركة يتحكّم بها المستخدم", d: "المستفيد يملك الموافقة. يستطيع رؤية مَن استلم ماذا، متى، ولماذا — ويستطيع السحب." },
        { t: "استمراريّة دون إعادة كشف", d: "العائلة تُسجَّل مرّة واحدة. استمراريّة الرعاية بين المؤسّسات لا تتطلّب إعادة تسجيل أو إعادة إثبات هويّة أو إعادة كشف صدمة." },
      ],
    },
    readiness: {
      title: "جاهزيّة قابليّة التشغيل البينيّ — صادقة اليوم، منظَّمة للغد.",
      sub: "لن نُسمّي شيئاً تكاملاً حتّى تتكامل المؤسّسات معه. هذا ما هو في الكود اليوم، وما نُوحِّده للمرحلة الثانية، وما هو على المسار البعيد.",
      columns: [
        {
          label: "تعمل في الإنتاج اليوم",
          status: "live" as const,
          items: [
            "سجلّ تدقيق غير قابل للتعديل على كلّ إجراء صلاحيّة",
            "RBAC حقيقيّ عبر 8 أسطح أدوار مؤسّسيّة",
            "دليل خدمات مؤسّسيّ موثَّق ومفتوح للاستكشاف العامّ",
            "التقاط موافقة نطاقيّة عند الاستقبال مع سطح للسحب",
            "توثيق مُحصَّن: قفل تسجيل دخول، جلسات قابلة للإبطال 12 ساعة",
          ],
        },
        {
          label: "نُوحِّده للمرحلة الثانية",
          status: "phase2" as const,
          items: [
            "صيغة مغلَّف موقَّع (Hash هويّة + نطاق + سبب + توقيع)",
            "واجهة اعتراف مرتبطة بالشركاء للتسليم المؤسّسيّ النطاقيّ",
            "نشر OpenAPI عام مع عمليّة توسيع محكومة",
            "إشارات منع التكرار وتطابُق الهويّة عبر المنظّمات",
            "صيغة رمز موافقة مُختبَرة ميدانيّاً مع مراجعة حوكمة الشركاء",
          ],
        },
        {
          label: "مدى بعيد (المرحلة 3+)",
          status: "future" as const,
          items: [
            "اعتراف مُجزَّأ بالمنطقة عبر مسارح إنسانيّة متعدّدة",
            "مراجعة أمنيّة مستقلّة (توافق SOC 2) واختبار اختراق طرف ثالث",
            "إقامة إقليميّة قابلة للتوصيل للالتزام بالولايات القضائيّة",
            "حوكمة مفتوحة للمؤسّسات المشاركة — لا قفل بمزوّد واحد",
            "معيار مفتوح دائم — الطبقة هي الصالح العام، لا المزوّد",
          ],
        },
      ],
      caveat: "حيث لم نُتكامَل بعد، نقول جاهزيّة وعمارة. حيث نعمل، نقول مباشر. لا نُضبِّب الفرق.",
    },
    pathways: {
      title: "أين يلامس سويفت المنتج المباشر اليوم.",
      sub: "المرحلة الأولى من البروتوكول مربوطة بالفعل بالأسطح التي يستخدمها المستفيدون والشركاء. كلّ مسار هو نقطة دخول حقيقيّة إلى طبقة التنسيق.",
      items: [
        { label: "طلب مساعدة", href: "/request-aid", desc: "يلتقط الحالة والموافقة النطاقيّة — خطوة المصدر في كلّ تدفّق بروتوكول." },
        { label: "تتبّع الحالة", href: "/track", desc: "يرى المستفيدون الحالة المباشرة والأولويّة والأوقات على حالتهم — السقالة التي ستُضاف إليها رؤية الخطوات في المرحلة الثانية." },
        { label: "دليل الخدمات", href: "/services", desc: "المرحلة الأولى من سويفت — مستلِمون مؤسّسيّون موثَّقون، قابلون للاستكشاف بالمحافظة والخدمة." },
        { label: "تسجيل الشركاء", href: "/register", desc: "يُدخل مؤسّسات جديدة إلى شبكة الاعتراف عبر تحقّق المدير." },
      ],
    },
    origin: {
      eyebrow: "من غزّة إلى العالم",
      title: "وُلدت في غزّة. مبنيّة للعالم الإنسانيّ.",
      body: "سويفت الإنسانيّ يُصمَّم داخل الاستجابة — من قِبَل أناس رأوا العائلة نفسها تُسجَّل سبع مرّات لدى سبع منظّمات، وقرّروا أنّ التشظّي ليس قانون طبيعة، بل خيار. البروتوكول مقصود ليتجاوز أصله: معيار تنسيق يستطيع أيّ نظام إنسانيّ تبنّيه، حوكمته جماعيّاً، والثقة به لأنّ القواعد مرئيّة.",
    },
    note: "حين تُشحن، طبقة التنسيق في بنّاؤو فلسطين ستكون بروتوكولاً، لا مستودع بيانات — والقصد التصميميّ ألّا تحتفظ أيّ مؤسّسة مشاركة ببيانات مستفيدين لا تراها منظّمتكم بالفعل تحت الموافقة. اليوم، توجد فقط بيانات حالات نشر واحد؛ البروتوكول هو المرحلة التالية.",
    spec: {
      protocolId: "RC-COORD-PROTO",
      version: "v0.1",
      status: "مسودّة",
      layer: "L05 · التنسيق",
      origin: "غزّة · 31.5°N · 34.4°E",
      classification: "معيار مفتوح · غير ملكيّ",
      labels: {
        protocol: "البروتوكول",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "المنشأ",
        classification: "التصنيف",
        sectionLabel: "قسم",
      },
    },
    envelope: {
      title: "المغلَّف الموقَّع — وحدة النقل.",
      sub: "كلّ تسليم مُوجَّه هو مغلَّف موقَّع بهذا الشكل. السجلّات الخام للمستفيدين لا تسافر في المغلَّف. المغلَّف هو ما يقرؤه المستلِم؛ والنطاق المرتبط بالمستلِم هو ما يستطيع رؤيته. الصيغة مسودّة وخاضعة لمراجعة حوكمة الشركاء قبل شحن المرحلة الثانية.",
      filename: "rc-coord-envelope.v0.1.json",
      schemaCaption: "صيغة مسودّة · خاضعة لمراجعة حوكمة الشركاء",
      lines: [
        { k: "envelope",    v: '"rc.coord.v0.1"',                                        c: "معرّف البروتوكول + الإصدار" },
        { k: "id",          v: '"<uuid>"',                                                c: "معرّف فريد عالميّاً للمغلَّف" },
        { k: "issued_at",   v: '"<iso8601>"',                                             c: "وقت مختوم من المصدر" },
        { k: "issuer",      v: '{ "org": "<org_id>", "sig": "<ed25519>" }',               c: "المؤسّسة المُوقِّعة" },
        { k: "subject",     v: '{ "id_hash": "<sha256>", "region": "<region>" }',         c: "هويّة مُجزَّأة، لا بيانات خام" },
        { k: "scope",       v: '["medical.read", "case.read"]',                           c: "ما يستطيع المستلِم رؤيته" },
        { k: "consent",     v: '{ "granted_at": "<iso8601>", "expires_at": "<iso8601>", "revocable": true }', c: "صريحة، محدودة الوقت، قابلة للسحب" },
        { k: "need",        v: '{ "type": "<medical|food|shelter|...>", "urgency": "<low|med|high>" }', c: "تلميح توجيه" },
        { k: "reason",      v: '"<short_string>"',                                        c: "غرض مقروء بشريّاً" },
        { k: "ledger_ref",  v: '"<append_only_hash>"',                                    c: "مرجع سجلّ التدقيق" },
      ],
      footnotes: [
        "موقَّع بمفتاح Ed25519 الخاصّ بالمؤسّسة المُصدرة.",
        "يتحقّق منه المستلِم عبر دليل المفاتيح المنشور لشبكة الاعتراف.",
        "كلّ قراءة تكتب قيداً جديداً في السجلّ — لا يستطيع المستلِم القراءة بصمت.",
      ],
    },
    topology: {
      title: "طوبولوجيا الشبكة — نسيج التنسيق.",
      sub: "المنظّمات المصدر تُوقِّع المغلَّفات. شبكة الاعتراف تُوجِّهها ضمن النطاق الممنوح. المنظّمات المقصودة تتصرّف. سجلّ التدقيق يرى كلّ خطوة. لا عقدة تُجمِّع السجلّ الكامل للمستفيد.",
      originLabel: "منظّمات مصدر",
      hubLabel: "شبكة الاعتراف",
      destLabel: "منظّمات مقصودة",
      auditLabel: "سجلّ التدقيق",
      legend: [
        { k: "envelope", label: "مغلَّف موقَّع (مقيَّد بالموافقة)" },
        { k: "audit", label: "قيد سجلّ غير قابل للتعديل (كلّ خطوة)" },
      ],
      footnote: "النسيج يحمل بيانات توجيه ومغلَّفات موقَّعة — لا محتوى سريريّاً خاماً. المستلِم يرى فقط النطاقات التي منحها المُصدر.",
    },
    specFooter: {
      version: "RC-COORD-PROTO · v0.1 · مسودّة",
      governance: "هذه مسودّة معيار مفتوح تُكتَب من داخل الاستجابة. نشر المرحلة الثانية سيمرّ بمراجعة حوكمة الشركاء وتدقيق أمنيّ مستقلّ قبل أن تُوجَّه أيّ مغلَّفات عابرة للمنظّمات في الإنتاج.",
      contact: "الشركاء المؤسّسيّون ومراجعو المعايير: راسلونا على partners@builderspalestine.com.",
    },
  },

  roles: {
    spec: {
      protocolId: "RC-ROLE-MATRIX",
      version: "v1.0",
      status: "حيّة",
      layer: "L00 · فاعلون مؤسّسيّون",
      origin: "غزّة · 31.5°N · 34.4°E",
      classification: "RBAC حقيقيّة · مُطبَّقة في الإنتاج",
      labels: {
        protocol: "المصفوفة",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "المنشأ",
        classification: "التصنيف",
        sectionLabel: "قسم",
      },
    },
    eyebrow: "بنية متعدّدة الأدوار — فاعلون مؤسّسيّون (L00)",
    title: "ثمانية أدوار مؤسّسيّة. بيئة تشغيل واحدة.",
    sub: "الاستجابة الإنسانيّة ليست مستخدمًا واحدًا. هي مستفيد ومتحقِّق ومشغِّل ومدقِّق ومموِّل ومسؤول — لكلٍّ منهم موافقة مختلفة، ونطاق مختلف، ومساءلة مختلفة. بنّاؤو فلسطين مبنيّة حول هذا الواقع. ثمانية أسطح أدوار مربوطة بطبقة RBAC الحيّة اليوم؛ لكلٍّ منها ما يُسمح له برؤيته فقط.",
    framework: {
      title: "الأدوار كفاعلين في النظام — لا كعناصر قائمة.",
      sub: "كلّ دور فاعل ذو نطاق في نظام التشغيل. الصلاحيّات ولوحات التحكّم ونقاط الدخول وحدود التدقيق تُعرَّف على مستوى الدور — لا تُلصَق صفحةً صفحة.",
    },
    matrix: {
      title: "مصفوفة الأدوار.",
      sub: "كلّ صفّ هو دور حقيقيّ مُطبَّق في طبقة RBAC الخلفيّة. كلّ صفّ يحمل نقطة دخوله، وسطح لوحة تحكّمه، ومسؤوليّة تدقيقه.",
      headers: {
        code: "الرمز",
        role: "الدور",
        sees: "يرى",
        controls: "يتحكّم في",
        entry: "نقطة الدخول",
        status: "الحالة",
      },
      rows: [
        { code: "BEN", role: "مستفيد", sees: "حالته الخاصّة، الوضع، الشركاء المعترَف بهم.", controls: "موافقته — دقيقة، قابلة للسحب، محدّدة بالوقت.", entry: "/request-aid · /track", status: "live" as const },
        { code: "VOL", role: "متطوّع", sees: "المهامّ المُسنَدة ضمن نطاق موافقته.", controls: "تحديثات ميدانيّة وملاحظات وضع مرتبطة بالإسناد.", entry: "/register (متطوّع)", status: "live" as const },
        { code: "ORG", role: "منظمة / مؤسّسة", sees: "حالات منظمته، الموافقات ذات النطاق، دليل الشركاء.", controls: "الاستقبال، توجيه الحالة، اعتراف مرتبط بالشركاء.", entry: "/register (منظمة)", status: "live" as const },
        { code: "VER", role: "متحقِّق / عامل ميداني", sees: "حالات في طابور التحقّق ضمن نطاق المراجع.", controls: "قرارات التحقّق مع تعليل إلزاميّ.", entry: "/register (متحقِّق)", status: "live" as const },
        { code: "FND", role: "مموِّل", sees: "نتائج تجميعيّة وملخّصات سجلّ — لا حالات خام.", controls: "النطاقات المموَّلة، مراجعات النتائج، سلاسل التدقيق.", entry: "مسار شركاء", status: "phase2" as const },
        { code: "AUD", role: "مدقِّق / رقابة", sees: "سجلّ متراكم لكلّ إجراء امتيازيّ.", controls: "فحص قراءة فقط للسلسلة — بلا صلاحيّة كتابة على الحالات.", entry: "منح من المسؤول", status: "live" as const },
        { code: "ADM", role: "مسؤول", sees: "إعدادات المنظمة، منح المستخدمين، صحّة النظام.", controls: "منح الأدوار، الموافقة على الشركاء، أسطح السياسة.", entry: "/admin/login", status: "live" as const },
        { code: "SUP", role: "وصيّ / حاكم", sees: "حوكمة المنصّة، فحوصات فصل الواجبات.", controls: "السياسة عبر المنظّمات، السحب الطارئ، تصدير التدقيق.", entry: "منح وصيّ", status: "live" as const },
      ],
      liveLabel: "حيّ",
      phase2Label: "خارطة طريق",
    },
    separation: {
      title: "فصل الواجبات — بالتصميم، لا بالعرف.",
      sub: "لا يستطيع دور واحد أن يُسجِّل ويتحقَّق ويوجِّه ويُدقِّق ويُغلق حالته الخاصّة. النظام يرفض التركيبات التي تُلغي الرقابة.",
      principles: [
        { t: "لا تحقّق ذاتي", d: "لا يمكن لمنظمة المنشأ أن تكون المتحقِّق الوحيد من استقبالها. التحقّق يُوجَّه إلى دور متحقِّق ذي نطاق." },
        { t: "لا قراءات صامتة", d: "كلّ قراءة امتيازيّة تكتب قيدًا في السجلّ. المدقِّقون يرون من رأى ماذا، ومتى، وضمن أيّ نطاق." },
        { t: "لا تسرّب بين المنظّمات", d: "الأدوار مرتبطة بالمنظمة. منظمة في المستأجر A لا تستطيع قراءة حالات المستأجر B — طبقة الاعتراف تنقل مغلَّفات ذات نطاق فقط." },
        { t: "لا إدارة صندوق أسود", d: "إجراءات المسؤول (منح الأدوار، الموافقات، السحوبات) قيود سجلّ متراكمة قابلة للمراجعة من المدقِّق." },
        { t: "قابلة للسحب افتراضيًّا", d: "كلّ منح دور قابل للسحب. السحب قيد سجلّ، لا حذف — المساءلة محفوظة حتى بعد انتهاء الوصول." },
        { t: "حالات طارئة بإذن وصيّ", d: "إجراءات الطوارئ عبر المنظّمات تتطلّب منح وصيّ (SUP) وتكتب قيد سجلّ عالي الأولويّة تفحصه رقابة مستقلّة." },
      ],
    },
    entryPoints: {
      title: "من أين يدخل كلّ دور إلى نظام التشغيل.",
      sub: "ما من باب أمامي واحد. كلّ فاعل يدخل عبر مسار مصمَّم لحدود موافقته ونطاق مساءلته.",
      lanes: [
        { actor: "مستفيد", path: "/request-aid", desc: "موافقة ذات نطاق عند الاستقبال. الحالة هي السجلّ الجامع منذ هذه اللحظة.", status: "live" as const },
        { actor: "منظّمة / NGO", path: "/register (منظمة)", desc: "تسجيل مؤسّسيّ مع تحقّق المسؤول قبل منح الاعتراف المرتبط بالشركاء.", status: "live" as const },
        { actor: "متطوّع", path: "/register (متطوّع)", desc: "مرتبط بمهامّ الإسناد. لا وصول قراءة قائم على أجسام الحالات.", status: "live" as const },
        { actor: "متحقِّق", path: "/register (متحقِّق)", desc: "طابور مرتبط بالمتحقِّق. القرارات تتطلّب تعليلًا إنسانيًّا يُكتَب في السجلّ.", status: "live" as const },
        { actor: "مسؤول", path: "/admin/login", desc: "إعدادات المنظمة، منح الأدوار، الموافقة على الشركاء — كلّها مُسجَّلة.", status: "live" as const },
        { actor: "مموِّل ومدقِّق", path: "مسار شركاء", desc: "يُدمَجون بموجب اتّفاق شراكة بنطاق صريح وحدود تدقيق.", status: "phase2" as const },
      ],
      footnote: "كلّ نقطة دخول تكتب أوّل قيد سجلّ عند أوّل إجراء — لا وصول مجهول إلى نظام التشغيل.",
    },
    specFooter: {
      version: "RC-ROLE-MATRIX · v1.0 · حيّة",
      governance: "مصفوفة الأدوار هي عمود RBAC الحقيقيّ — مُطبَّق في الواجهة الخلفيّة، ظاهر في سجلّ التدقيق، قابل للمراجعة من الرقابة. الأدوار الجديدة تُشحن فقط بعد تعريف نطاقها ولوحتها وحدود تدقيقها ومراجعتها.",
      contact: "الشركاء المؤسّسيّون الذين يطلبون سطح دور جديد: راسلونا على partners@builderspalestine.com.",
    },
  },

  gateway: {
    spec: {
      protocolId: "RC-ACCESS-GW",
      version: "v0.2",
      status: "جزئيّة",
      layer: "L03 · الوصول",
      origin: "غزّة · 31.5°N · 34.4°E",
      classification: "توجيه يصون الكرامة · مرتبط بالموافقة",
      labels: {
        protocol: "البوّابة",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "المنشأ",
        classification: "التصنيف",
        sectionLabel: "قسم",
      },
    },
    eyebrow: "بوّابة الوصول للخدمات — طبقة الوصول (L03)",
    title: "من هويّة موثّقة إلى الخدمة الصحيحة — دون إعادة تسجيل أو إعادة كشف أو إعادة إثبات.",
    sub: "يُحكَم على نظام التشغيل الإنسانيّ بما يحدث بعد الاعتراف بعائلة. طبقة الوصول في بنّاؤو فلسطين توجّه الهويّة الموثّقة إلى نطاق الخدمة الصحيح — غذاء، مأوى، طبّ، نقد، حماية، تعليم، إحالة شركاء — ضمن موافقة ذات نطاق، بافتراضات آمنة ضدّ الرفض، ولا تُغلَق طلبًا تلقائيًّا أبدًا.",
    framework: {
      title: "الوصول إلى الخدمات كطبقة — لا كقائمة.",
      sub: "بوّابة الوصول هي سطح التوجيه بين الهويّة والمساعدة. تنقل طلبات ذات نطاق عبر سبعة نطاقات خدمة مؤسّسيّة بعقد موافقة موحَّد.",
    },
    domains: {
      title: "سبعة نطاقات خدمة — عقد وصول واحد.",
      sub: "كلّ نطاق يملكه شريك مؤسّسيّ تحت مغلَّف الموافقة نفسه. ينتقل المستفيد بين النطاقات دون إعادة تسجيل — الحالة، لا النموذج، تتبع العائلة.",
      headers: {
        domain: "النطاق",
        owner: "المالك المؤسّسيّ",
        scope: "النطاق الممنوح",
        status: "الحالة",
      },
      rows: [
        { domain: "الغذاء", owner: "منظّمات إغاثة الغذاء · شركاء WFP", scope: "household.size · location · distribution.window", status: "live" as const },
        { domain: "المأوى", owner: "مجموعات المأوى · منسّقون بلديّون", scope: "household.size · displacement.status · region", status: "phase2" as const },
        { domain: "الطبّ", owner: "العيادات · شركاء MSF · مسعفون ميدانيّون", scope: "medical.read · urgency · referral.target", status: "phase2" as const },
        { domain: "المساعدة النقديّة", owner: "منظّمات التحويل النقديّ · برامج ممموَّلة", scope: "household.size · vulnerability.score · disbursement.window", status: "phase2" as const },
        { domain: "الحماية", owner: "حماية الطفل · شركاء العنف الأسريّ · أخصّائيّو حالة", scope: "case.read (مقيَّد) · referral.target · safety.flag", status: "phase2" as const },
        { domain: "التعليم", owner: "مجموعات التعليم · شركاء المدارس", scope: "child.count · age.bands · location", status: "future" as const },
        { domain: "إحالة الشركاء", owner: "شبكة الاعتراف · تسليم مؤسّسيّ ذو نطاق", scope: "envelope.scope · receiver.bound · ledger.write", status: "phase2" as const },
      ],
      liveLabel: "حيّ",
      phase2Label: "خارطة طريق",
      futureLabel: "أفق بعيد",
    },
    flow: {
      title: "تدفّق الوصول — من الهويّة إلى الخدمة في خمس خطوات محوكَمة.",
      sub: "كلّ خطوة مرتبطة بالموافقة، مُسجَّلة، آمنة ضدّ الرفض. النظام لا يرفض طلبًا تلقائيًّا — يُظهر التوجيه أو الطابور أو التصعيد، مع إنسان في الحلقة في كلّ قرار.",
      steps: [
        { t: "هويّة معترَف بها", d: "يصل المستفيد بهاش هويّة موثّق — لا إعادة تسجيل، لا إعادة كشف للصدمة.", status: "live" as const },
        { t: "تسجيل الطلب", d: "تُسجَّل الحاجة بموافقة ذات نطاق: أيّ نطاق، أيّ مؤسّسة، أيّ إلحاح.", status: "live" as const },
        { t: "فرز + تسجيل نقاط", d: "تسجيل نقاط شفّاف يعمل مع المراجع البشريّ في الحلقة. النظام لا يقرّر وحده.", status: "live" as const },
        { t: "التوجيه", d: "يُوجَّه المغلَّف الموقَّع إلى أكثر متلقٍّ مقدرة في شبكة الاعتراف ضمن النطاق الممنوح.", status: "phase2" as const },
        { t: "الخدمة + التتبّع", d: "تُقدَّم الخدمة. يتتبّع المستفيد الوضع. كلّ قفزة تُكتَب في سجلّ التدقيق المتراكم.", status: "live" as const },
      ],
    },
    principles: {
      title: "مبادئ الوصول — ما ترفضه البوّابة.",
      sub: "يمكن تسليح طبقات الوصول كحرّاس بوّابات. نسمّي أنماط الفشل التي ترفضها البوّابة، ليكون ما تفعله موثوقًا.",
      items: [
        { t: "لا رفض تلقائيّ", d: "النظام لا يُغلق طلبًا دون قرار بشريّ مقابل قواعد منشورة. الرفض قابل للتدقيق، لا صامت أبدًا." },
        { t: "لا إعادة تسجيل", d: "الهويّة المعترَف بها معترَف بها عبر النطاقات. لا يُطلَب من العائلات أن تعيد سرد قصّتها لتصل إلى خدمة ثانية." },
        { t: "لا تجميع للبيانات الخام", d: "أصحاب النطاقات يستلمون مغلَّفات ذات نطاق — لا الحالة الكاملة. السجلّ الخام لا يُجمَع خارج حدود الموافقة." },
        { t: "لا حواجز دفع", d: "الوصول لا يُسعَّر أبدًا. البرامج الممموَّلة تعمل ضمن نطاقها دون جعل المساعدة مشروطة بمعاملة." },
        { t: "لا تجاوز للموافقة", d: "حتى المسؤول لا يستطيع توجيه حالة خارج الموافقة الممنوحة. التوجيه الطارئ خارج النطاق يتطلّب منح وصيّ وقيد سجلّ." },
        { t: "لا صمت عند الفشل", d: "حين لا يكون لدى نطاق طاقة، تُظهر البوّابة موضع الطابور والانتظار ومسار التصعيد — لا بابًا مغلقًا." },
      ],
    },
    specFooter: {
      version: "RC-ACCESS-GW · v0.2 · جزئيّة",
      governance: "النطاقات الحيّة تعمل بعقد الموافقة نفسه المعتمد في باقي نظام التشغيل. النطاقات في خارطة الطريق تُشحن فقط بعد تعريف مالكها المؤسّسيّ ومخطّط نطاقها وحدود سجلّها ومراجعتها.",
      contact: "شركاء الخدمات المؤسّسيّون: راسلونا على partners@builderspalestine.com.",
    },
  },

  infra: {
    spec: {
      protocolId: "RC-INFRA-STACK",
      version: "v0.3",
      status: "جزئيّة",
      layer: "L-INFRA · النشر + الصمود",
      origin: "غزّة · 31.5°N · 34.4°E",
      classification: "عمارة اليوم · تصليب على خارطة الطريق",
      labels: {
        protocol: "البنية",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "المنشأ",
        classification: "التصنيف",
        sectionLabel: "قسم",
      },
    },
    eyebrow: "البنية التحتيّة + الصمود — طبقة النشر",
    title: "عمارة قابلة للمراجعة. صمود مصمَّم للسياقات الهشّة.",
    sub: "البنية التحتيّة للاستجابة الإنسانيّة لا يمكن أن تَعِد بتسعة أصفار من بيان صحفيّ. بنّاؤو فلسطين تنشر عمارتها الفعليّة، وما هو مُصلَّب اليوم، وما هو على طريق المراجعة المستقلّة — حتى يستطيع الشركاء المؤسّسيّون تقييم المنصّة بنفس المعايير التي يطبّقونها على أنظمتهم.",
    framework: {
      title: "موقف عمارة، لا جدار شعارات تقنيّة.",
      sub: "كلّ طبقة أدناه تسمّي التقنيّة في الإنتاج، ومسؤوليّتها، ومستوى تصليبها الحاليّ. لا ندّعي موقفًا لا نستطيع الدفاع عنه.",
    },
    stack: {
      title: "مكدّس التقنيّة — تطبيق صريح.",
      sub: "كلّ صفّ مربوط في الإنتاج اليوم ما لم يُوسَم بـ«خارطة طريق». التطبيقات تخضع لمراجعة أمنيّة مستمرّة وحوكمة الشركاء.",
      headers: {
        layer: "الطبقة",
        tech: "التقنيّة المستخدمة",
        role: "الدور في النظام",
        status: "الحالة",
      },
      rows: [
        { layer: "الواجهة الأماميّة", tech: "React · TypeScript · Vite · Tailwind", role: "واجهات ثنائيّة اللغة (AR/EN) بـ RTL أوّلًا للمستفيدين والشركاء والمسؤولين.", status: "live" as const },
        { layer: "سطح API", tech: "Node.js · Express · OpenAPI", role: "سطح REST مكتوب يُولَّد من مواصفة OpenAPI واحدة — العملاء يُولَّدون من مصدر حقيقة واحد.", status: "live" as const },
        { layer: "تخزين البيانات", tech: "PostgreSQL · Drizzle ORM", role: "تخزين علائقيّ للحالات والشركاء وسجلّ التدقيق ومنح RBAC. مُهجَّر بمخطّطات، لا بأيدٍ.", status: "live" as const },
        { layer: "المصادقة + الجلسات", tech: "مصادقة مُصلَّبة · جلسات 12 ساعة قابلة للسحب · قفل تسجيل الدخول", role: "مصادقة مرتبطة بالجلسة مع سحب وقفل وتدقيق متراكم على كلّ إجراء امتيازيّ.", status: "live" as const },
        { layer: "سجلّ التدقيق", tech: "Postgres متراكم + مرتكزات سجلّ", role: "كلّ قراءة وكتابة امتيازيّة تكتب قيد سجلّ — المدقِّقون يرون السلسلة من الطرف للطرف.", status: "live" as const },
        { layer: "الذكاء / الفرز", tech: "محرّك قواعد شفّاف + مراجعة بشريّة", role: "تسجيل نقاط فرز بناءً على قواعد مع المراجع البشريّ في الحلقة — لا نموذج معتم يقرّر.", status: "live" as const },
        { layer: "تخزين الكائنات", tech: "تخزين كائنات سحابيّ", role: "تخزين ذو نطاق لمستندات التحقّق ضمن سياسات وصول لكلّ مستأجر.", status: "phase2" as const },
        { layer: "المراقبة", tech: "تسجيل مهيكل · تتبّع طلبات", role: "رؤية تشغيليّة لنشاط السجلّ وميزانيّات التأخّر وميزانيّات الأخطاء.", status: "phase2" as const },
        { layer: "مراجعة أمنيّة", tech: "تدقيق أمنيّ مستقلّ · توافق SOC 2", role: "اختبار اختراق مستقلّ وتوافق SOC 2 قبل أن تُوجَّه أيّ مغلَّفات عابرة للمنظّمات في الإنتاج.", status: "future" as const },
      ],
      liveLabel: "حيّ",
      phase2Label: "خارطة طريق",
      futureLabel: "أفق بعيد",
    },
    deployment: {
      title: "موقف النشر — ما يُشحَن، وكيف يُشحَن.",
      sub: "انضباط البنية التحتيّة أهمّ من رسم بيانيّ أنيق. نسمّي موقف النشر اليوم، والطريق إلى صمود متعدّد المناطق.",
      principles: [
        { t: "نشر منطقة واحدة اليوم", d: "تعمل المنصّة كنشر منطقة واحدة مع نسخ احتياطيّ يوميّ مشفَّر. لا ادّعاء صامت متعدّد المناطق — ما نُشغِّله هو ما نقوله." },
        { t: "هجرات مُدارة بمخطّطات", d: "تغييرات قاعدة البيانات تُشحَن عبر هجرات مُصدَّرة قابلة للمراجعة. لا تعديل يدويّ على الإنتاج، لا انجراف مفاجئ." },
        { t: "عقد API مكتوب", d: "مواصفة OpenAPI واحدة تُولِّد أنواع الخادم وحزم العملاء. تكاملات الشركاء تراجع نفس العقد الذي يستهلكه عملاؤنا." },
        { t: "بناءات قابلة للتكرار", d: "تُشحَن الواجهة الأماميّة وAPI من نفس monorepo ببناءات حتميّة — كلّ إصدار قابل للتكرار والتدقيق." },
        { t: "خارطة طريق مقسَّمة بالمناطق", d: "اعتراف مقسَّم بالمناطق وإقامة قضائيّة قابلة للتوصيل على طريق المرحلة الثالثة — لا يُدَّعى كحيّ." },
        { t: "لا قفل بائع بالتصميم", d: "سطح OpenAPI، السجلّ المتراكم، ومخطّط المغلَّف القياسيّ تعني أنّ المؤسّسات المشاركة ليست مقفلة على البائع." },
      ],
    },
    resilience: {
      title: "صمود للبيئات الهشّة — مصمَّم حيث الشبكة غير موثوقة.",
      sub: "البنية التحتيّة المبنيّة داخل الاستجابة مبنيّة لانقطاع التيار والاتّصال المتقطّع وشحّ النطاق. هذه قيود هندسيّة حقيقيّة، لا شعارات.",
      principles: [
        { t: "تحمّل اتّصال متقطّع", d: "التدفّقات الحرجة (الاستقبال، الفرز، الوضع) مصمَّمة لإعادة المحاولة بأمان. النظام لا يفقد طلبًا بصمت أبدًا." },
        { t: "واجهة واعية للنطاق", d: "الواجهة الأماميّة دلاليّة أوّلًا، RTL أوّلًا، وخفيفة — لا SPAs ثقيلة بميغابايتات تفشل على الاتّصالات الميدانيّة." },
        { t: "نسخ احتياطيّ يوميّ مشفَّر", d: "نسخ احتياطيّ لقاعدة البيانات مشفَّرة في الراحة ومُدوَّرة. إجراءات الاسترداد موثّقة ومُتدرَّب عليها." },
        { t: "جلسات قابلة للسحب من الخادم", d: "جلسات 12 ساعة قابلة للسحب مركزيًّا تعني أنّ جهازًا مُختَرَقًا يمكن قطعه مركزيًّا — دون إعادة بناء الثقة العالميّة." },
        { t: "افتراضات آمنة ضدّ الرفض", d: "حين تكون خدمة لاحقة غير متاحة، يُطابق النظام بحالة مرئيّة — لا يسقط طلب مستفيد بصمت." },
        { t: "مراجعة مستقلّة على الطريق", d: "تجاوز الفشل متعدّد المناطق، اختبار الاختراق المستقلّ، وتوافق SOC 2 صراحةً مرحلة ثالثة — نُصلِّب قبل أن نَدَّعي." },
      ],
    },
    specFooter: {
      version: "RC-INFRA-STACK · v0.3 · جزئيّة",
      governance: "هذا موقف العمارة كما هو اليوم. ادّعاءات التصليب موسومة صراحةً بـ«حيّ» أو «خارطة طريق». المراجعة الأمنيّة المستقلّة وتوافق SOC 2 سيُشحنان قبل أن تُوجَّه أيّ مغلَّفات عابرة للمنظّمات في الإنتاج.",
      contact: "مراجعو الأمن وشركاء البنية التحتيّة: راسلونا على security@builderspalestine.com.",
    },
  },

  governance: {
    spec: {
      protocolId: "RC-GOV-LEDGER",
      version: "v0.2",
      status: "جزئيّة",
      layer: "L-GOV · الحوكمة + المساءلة",
      origin: "غزّة · 31.5°N · 34.4°E",
      classification: "قابل للمراجعة من المموِّلين والمدقِّقين",
      labels: {
        protocol: "الميثاق",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "المنشأ",
        classification: "التصنيف",
        sectionLabel: "قسم",
      },
    },
    eyebrow: "الحوكمة + المساءلة — طبقة الرقابة",
    title: "قابلة للمراجعة من المموِّلين. مسؤولة أمام الرقابة. لا تُرفَض أمام أحد.",
    sub: "المنصّات الإنسانيّة إمّا تكسب الثقة المؤسّسيّة أو لا. بنّاؤو فلسطين تنشر الضوابط التي يحتاجها المموّلون والمدقّقون والرقابة للتحقّق قبل أن يوصوا أو يموّلوا أو يندمجوا. كلّ ادّعاء أدناه مرتكز على سجلّ التدقيق الحيّ أو موسوم صراحةً بـ«خارطة طريق».",
    framework: {
      title: "الحوكمة كطبقة — لا كملفّ سياسة PDF.",
      sub: "الصلاحيّات والتدقيق والموقف الأخلاقيّ للذكاء وشفافيّة المموِّلين مُرمَّزة في المنصّة نفسها. المراجعون لا يحتاجون أخذ كلامنا — يراجعون السجلّ.",
    },
    controls: {
      title: "سطح الضوابط — ما يمكن للرقابة التحقّق منه.",
      sub: "كلّ صفّ سطح ضابط يمكن للمدقِّق فحصه اليوم، إضافةً لخطوة المعيرة على طريق المرحلة الثالثة. لا نَعِد بشفافيّة لا نستطيع إثباتها.",
      headers: {
        control: "الضابط",
        what: "ما يغطّيه",
        verifies: "كيف تتحقّق الرقابة",
        status: "الحالة",
      },
      rows: [
        { control: "سجلّ تدقيق متراكم", what: "كلّ قراءة وكتابة امتيازيّة — من، على ماذا، متى، ضمن أيّ نطاق.", verifies: "فحص قراءة فقط للسجلّ بدور AUD.", status: "live" as const },
        { control: "RBAC حقيقيّة", what: "ثمانية أدوار مُطبَّقة بفصل واجبات — لا دور يستطيع طيّ السلسلة.", verifies: "منح الأدوار وتغييراتها هي ذاتها قيود سجلّ.", status: "live" as const },
        { control: "موافقة ذات نطاق عند الاستقبال", what: "موافقة تُسجَّل عند الاستقبال بنطاق وانتهاء وسطح سحب.", verifies: "منح الموافقة وسحبها قابل للفحص من AUD.", status: "live" as const },
        { control: "جلسات قابلة للسحب من الخادم", what: "جلسات 12 ساعة قابلة للسحب مركزيًّا، مع قفل تسجيل عند الإساءة.", verifies: "سحوبات الجلسة والقفل مُسجَّلة في السجلّ.", status: "live" as const },
        { control: "بوّابة شفافيّة المموِّلين", what: "ملخّصات نتائج وسجلّ تجميعيّة ذات نطاق على البرامج المموَّلة.", verifies: "المموِّل يقرأ عروضًا تجميعيّة فقط — لا حالات خام.", status: "phase2" as const },
        { control: "تدقيق أمنيّ مستقلّ", what: "اختبار اختراق طرف ثالث + توافق SOC 2.", verifies: "تقرير خارجيّ يُنشَر على المؤسّسات المشاركة.", status: "future" as const },
        { control: "حوكمة مفتوحة للمعيار", what: "مراجعة حوكمة شركاء لمخطّط المغلَّف وواجهة الاعتراف.", verifies: "معيار مُصدَّر بعمليّة توسيع عامّة.", status: "phase2" as const },
        { control: "موقف ذكاء أخلاقيّ", what: "لا تسجيل نقاط معتم · لا رفض ذاتيّ · قواعد منشورة · دورة مراجعة تحيّز.", verifies: "تعريفات القواعد وسجلّات القرار البشريّ قابلة للفحص.", status: "live" as const },
      ],
      liveLabel: "حيّ",
      phase2Label: "خارطة طريق",
      futureLabel: "أفق بعيد",
    },
    funder: {
      title: "ثقة المموِّل — ما تثبته المنصّة، لا ما تَعِد به.",
      sub: "المموِّلون يحتاجون رؤية تقليل التكرار، نزاهة نطاق الصرف، ومتابعة مرئيّة. المنصّة مبنيّة بحيث كلّ من هذه حقيقة سجلّ، لا ادّعاء تسويقيّ.",
      items: [
        { t: "تقلّل التكرار بنيويًّا", d: "هويّة موثّقة واحدة معترَف بها عبر منظمات الشركاء — البرامج المموَّلة لا تدفع لنفس الأسرة مرّتين." },
        { t: "نطاق التمويل مُطبَّق", d: "البرامج المموَّلة تعمل ضمن نطاقها الممنوح. النظام يرفض التوجيه خارج النطاق دون إذن وصيّ وقيد سجلّ." },
        { t: "قراءات نتائج، لا حالات خام", d: "المموّلون يرون ملخّصات نتائج وسجلّ تجميعيّة ذات نطاق على برامجهم — لا سجلّات مستفيدين خام." },
        { t: "استمراريّة عبر المؤسّسات", d: "حين ينتقل مستفيد بين منظمات الشركاء، تتبعه الحالة. النتائج المموَّلة لا تضيع في التشظّي." },
        { t: "الرفض قابل للتدقيق", d: "كلّ رفض مساعدة قرار بشريّ مقابل قواعد منشورة بقيد سجلّ — لا فعل حراسة صامت أبدًا." },
        { t: "لا بيع بيانات أبدًا", d: "بيانات المستفيدين لا تُباع ولا تُنقَّد ولا تُشارَك خارج حدود الموافقة. هذا مُطبَّق في المنصّة، لا موعود في تذييل." },
      ],
    },
    differentiation: {
      title: "ما هي — وما ليست.",
      sub: "وضوح الفئة جزء من المساءلة. نسمّي ما ترفض المنصّة أن تكونه، حتى يُقيَّم ما هي بصدق.",
      notLabel: "ليست هذا",
      isLabel: "هذا",
      notList: [
        "موقع منظمة بزرّ تبرّع",
        "CRM موجَّه للمموِّلين بهويّة خيريّة",
        "متعقّب حالات بسيط",
        "تطبيق هويّة رقميّة بلا طبقة تنسيق",
        "غلاف ذكاء رقيق فوق نموذج استقبال عامّ",
        "SaaS مقفل على بائع ببيانات ملكيّة",
      ],
      isList: [
        "نظام تشغيل للاستجابة الإنسانيّة، وُلد في غزّة",
        "طبقة تنسيق مرتبطة بالموافقة بين المؤسّسات",
        "عمود RBAC + تدقيق قابل للمراجعة من الرقابة",
        "طبقة فرز شفّافة بإنسان دائمًا في الحلقة",
        "معيار مفتوح بعمليّة توسيع محوكَمة من الشركاء",
        "منصّة ادّعاءاتها مرتكزة على سجلّ يستطيع المدقِّق قراءته",
      ],
    },
    specFooter: {
      version: "RC-GOV-LEDGER · v0.2 · جزئيّة",
      governance: "الضوابط الحيّة مُطبَّقة في المنصّة وقابلة للمراجعة من الرقابة اليوم. ضوابط خارطة الطريق (التدقيق الأمنيّ المستقلّ، بوّابة شفافيّة المموِّلين، الحوكمة المفتوحة العامّة) ستنشر تقاريرها ووثائق عمليّاتها كما تُشحَن — لا قبل ذلك.",
      contact: "المموّلون والمدقّقون ومراجعو الرقابة: راسلونا على oversight@builderspalestine.com.",
    },
  },

  scenarios: {
    spec: {
      protocolId: "RC-SCENARIOS",
      version: "v1.0",
      status: "عرض",
      layer: "L-DEMO · مسارات شاملة من الطرف إلى الطرف",
      origin: "غزّة · 31.5°ش · 34.4°ق",
      classification: "توضيحيّة · مرتكزة على المنتج الحيّ",
      labels: {
        protocol: "السيناريوهات",
        version: "الإصدار",
        status: "الحالة",
        layer: "طبقة النظام",
        origin: "الأصل",
        classification: "التصنيف",
        sectionLabel: "السيناريو",
      },
    },
    eyebrow: "سيناريوهات شاملة — كيف يبدو نظام التشغيل وهو يعمل",
    title: "خمسة مسارات كاملة. بيئة تشغيل واحدة منسَّقة.",
    sub: "طلب المراجعون أن يَروا كيف تبدو بنّاؤو فلسطين في الواقع. هذه هي المسارات الخمسة الأكثر تمثيلًا لنظام التشغيل وهو يعمل — المستفيد، المنظَّمة الشريكة، الحالة المُوجَّهة، المموِّل، والمستخدم الذي يبدأ بالصوت. كلّ خطوة تُسمّي الدور والحالة والأثر المسجَّل في السجلّ. الشخصيّات توضيحيّة؛ خطوات سير العمل مرتكزة على أسطح المنتج الحيّة وعلى ورقات المواصفات المنشورة.",
    framework: {
      title: "كيف تُقرأ هذه السيناريوهات.",
      sub: "يحمل كلّ سيناريو ملاحظة شخصيّة (توضيحيّة)، ورموز الأدوار من مصفوفة L00، وحالة كلّ خطوة (حيّة أو على خارطة الطريق)، والأثر المكتوب في السجلّ. حيث تكون الخطوة على خارطة الطريق، تُوسَم بوضوح — لا تُخلط بما هو حيّ اليوم.",
    },
    legendLive: "حيّ في المنتج اليوم",
    legendRoadmap: "على خارطة طريق البروتوكول",
    personaLabel: "الشخصيّة",
    rolesLabel: "الأدوار",
    outcomeLabel: "النتيجة",
    auditLabel: "أثر السجلّ",
    illustrativeNote: "الشخصيّة توضيحيّة؛ خطوات سير العمل تشير إلى أسطح منتج حقيقيّة وإلى ورقات المواصفات المنشورة (RC-COORD-PROTO، RC-AIOPS، RC-ROLE-MATRIX، RC-ACCESS-GW، RC-INFRA-STACK، RC-GOV-LEDGER).",
    list: [
      {
        n: "01",
        title: "مسار المستفيد — من الطلب إلى هويّة معترَف بها.",
        persona: "عائلة مهجَّرة في شمال غزّة · المخيّم 4 تحتاج متابعة طبّيّة بعد التحقّق الأوّل.",
        roles: ["مستفيد", "مدقِّق", "منظَّمة"],
        steps: [
          { t: "طلب المساعدة", d: "العائلة تُقدِّم طلبًا محدَّد النطاق عبر /request-aid مع موافقة صريحة عند الإدخال.", status: "live" as const, audit: "السجلّ: case.created · النطاق ملتقَط" },
          { t: "تقدير الفرز", d: "فرز شفّاف قائم على قواعد يُقدِّر الحالة. المراجع يرى الدرجة وأسبابها.", status: "live" as const, audit: "السجلّ: triage.scored · إصدار القواعد مثبَّت" },
          { t: "تحقّق بشريّ", d: "مدقِّق ضمن نطاقه يُراجع الحالة بتسبيب مكتوب إلزاميّ قبل أيّ قرار.", status: "live" as const, audit: "السجلّ: verification.recorded · هويّة المراجع مسجَّلة" },
          { t: "هويّة معترَف بها", d: "الحالة المُتحقَّق منها تصبح السجلّ الرسميّ. العائلة تُتابع الحالة من /track.", status: "live" as const, audit: "السجلّ: identity.recognized · الرسميّ مضبوط" },
          { t: "استمراريّة عبر الخدمات", d: "عند الحاجة لخدمة ثانية، الحالة تتبع العائلة — لا تسجيل من جديد، لا كشف من جديد.", status: "phase2" as const, audit: "السجلّ: continuity.event · النطاق ممنوح" },
        ],
        outcome: "هويّة واحدة موثَّقة، يُعترف بها مرّة، لا تُسجَّل من جديد — الأساس الذي تعتمد عليه باقي السيناريوهات.",
      },
      {
        n: "02",
        title: "مسار التحاق الشريك — مؤسَّسة تنضمّ إلى شبكة الاعتراف.",
        persona: "منظَّمة محلّيّة في خان يونس تقدّم تنسيق المأوى تطلب صفة الشريك.",
        roles: ["منظَّمة", "إدارة", "مدقِّق"],
        steps: [
          { t: "تسجيل الشريك", d: "المنظَّمة تُقدِّم طلب شراكة حقيقيًّا عبر /register بسياق مؤسَّسيّ قابل للتحقّق.", status: "live" as const, audit: "السجلّ: partner.requested · حقول المنظَّمة مُجزَّأة" },
          { t: "مراجعة الإدارة", d: "الإدارة تُراجع الطلب بسياق قرار إلزاميّ قبل القبول أو الرفض.", status: "live" as const, audit: "السجلّ: partner.decision · هويّة الإداريّ مسجَّلة" },
          { t: "إشعار", d: "القبول أو الرفض يُبلَّغ للشريك مع التسبيب.", status: "live" as const, audit: "السجلّ: partner.notified · القناة مسجَّلة" },
          { t: "إدراج في الدليل", d: "الشركاء المعتمَدون يظهرون في دليل الخدمات العامّ مع وصول للتعديل الذاتيّ على بطاقتهم.", status: "live" as const, audit: "السجلّ: directory.published · نطاق الشريك مضبوط" },
          { t: "تسليم الاعتراف", d: "الشريك يصبح متلقّيًا ضمن نطاقه في شبكة الاعتراف عبر واجهة برمجيّة مرتبطة به.", status: "phase2" as const, audit: "السجلّ: recognition.granted · النطاق منشور" },
        ],
        outcome: "مؤسَّسة جديدة تنضمّ إلى شبكة الاعتراف فقط بعد مراجعة إداريّة وقبول مرتكز على السجلّ — لا بصمت.",
      },
      {
        n: "03",
        title: "مسار حالة مُوجَّهة — مغلَّف واحد، أربعة فاعلين ضمن نطاقاتهم.",
        persona: "حالة طبّيّة أصلها منظَّمة A تُوجَّه بموافقة إلى عيادة B ويراها مموِّل C ومدقِّق D.",
        roles: ["منظَّمة", "مدقِّق", "مموِّل", "رقابة"],
        steps: [
          { t: "الأصل يوقّع المغلَّف", d: "منظَّمة A تُؤلِّف مغلَّفًا موقَّعًا حسب مخطَّط RC-COORD-PROTO: بصمة هويّة + نطاق + سبب + توقيع.", status: "phase2" as const, audit: "السجلّ: envelope.signed · المنظَّمة المُصدِرة مسجَّلة" },
          { t: "توجيه عبر الاعتراف", d: "شبكة الاعتراف تُوجِّه المغلَّف ضمن النطاق الممنوح — الحمولة لا تتجاوز الموافقة أبدًا.", status: "phase2" as const, audit: "السجلّ: envelope.routed · النطاق مرتبط" },
          { t: "قراءة في وجهة محدَّدة النطاق", d: "عيادة B تقرأ فقط النطاق الطبّيّ الممنوح — لا الحالة الكاملة.", status: "phase2" as const, audit: "السجلّ: envelope.parsed · هويّة المتلقّي مسجَّلة" },
          { t: "قراءة المموِّل للنتيجة", d: "مموِّل C يرى نتيجة مُجمَّعة ضمن نطاق البرنامج المموَّل — لا الحالات الخامّ.", status: "phase2" as const, audit: "السجلّ: outcome.read · النطاق تجميعيّ" },
          { t: "تفتيش المدقِّق", d: "مدقِّق D يقرأ السلسلة المُلحَقة فقط من البداية للنهاية — كلّ خطوة، كلّ نطاق، كلّ توقيت.", status: "live" as const, audit: "السجلّ: audit.read · السلسلة كاملة" },
        ],
        outcome: "أربع مؤسَّسات تعمل على حالة واحدة بموافقة واحدة — ولا فاعل يجمع السجلّ الكامل للمستفيد أبدًا.",
      },
      {
        n: "04",
        title: "مسار رؤية المموِّل — من تمويل البرنامج إلى يقين النتيجة.",
        persona: "مموِّل إنسانيّ يدعم برنامج مساعدات نقديّة في محافظتين ويحتاج رؤية مرتكزة على السجلّ.",
        roles: ["مموِّل", "إدارة", "رقابة"],
        steps: [
          { t: "النطاق المموَّل مفروض", d: "برنامج المموِّل يعمل داخل النطاق الممنوح. التوجيه خارجه يستلزم تجاوزًا من المُشرِف وإدخالًا في السجلّ.", status: "phase2" as const, audit: "السجلّ: scope.enforced · رقم البرنامج مثبَّت" },
          { t: "قراءات نتائج تجميعيّة", d: "المموِّل يقرأ نتيجة مُجمَّعة وملخّصات السجلّ — لا سجلّات مستفيدين خامّ.", status: "phase2" as const, audit: "السجلّ: aggregate.read · النطاق مرتبط" },
          { t: "إشارة الازدواج", d: "شبكة الاعتراف تُشير عند التعرّف على أسر عبر شركاء — البرامج المموَّلة لا تدفع مرّتين.", status: "phase2" as const, audit: "السجلّ: dedup.signal · درجة المطابقة مسجَّلة" },
          { t: "تأكيد الاستمراريّة", d: "عند انتقال المستفيدين بين الشركاء، تُكتب أحداث استمراريّة الرعاية في السجلّ.", status: "phase2" as const, audit: "السجلّ: continuity.event · الشركاء مرتبطون" },
          { t: "شفافيّة آمنة على الرفض", d: "كلّ رفض مساعدة يُصبح إدخالًا في السجلّ مقابل قواعد منشورة — المموِّل يرى أنّ شيئًا لم يُحجب بصمت.", status: "live" as const, audit: "السجلّ: refusal.recorded · إصدار القاعدة" },
        ],
        outcome: "يقين على النتيجة دون الوصول إلى الحالات الخامّ — ثقة المموِّل مرتكزة على السجلّ، لا على الكتيّب.",
      },
      {
        n: "05",
        title: "مسار البدء بالصوت — إتاحة وكرامة عند الإدخال.",
        persona: "قريب مسنّ بقدرة قراءة محدودة وبصر محدود يحتاج تسجيل الأسرة.",
        roles: ["مستفيد", "متطوّع", "مدقِّق"],
        steps: [
          { t: "إدخال مدعوم بالصوت", d: "أسطح إدخال مدعومة بالصوت وتأكيد بالرموز مصمَّمة لإتاحة الإدخال دون اشتراط القراءة.", status: "phase2" as const, audit: "السجلّ: intake.modality · علامة إتاحة" },
          { t: "نطاق المساعدة بالمتطوّع", d: "إن ساعد متطوّع، تُسجَّل المساعدة — الحالة تظلّ ملك المستفيد.", status: "live" as const, audit: "السجلّ: assist.recorded · هويّة المتطوّع مسجَّلة" },
          { t: "موافقة محدَّدة النطاق بصوت واضح", d: "نطاق الموافقة يُقرأ بالعربيّة الواضحة ويُؤكَّد قبل تأليف أيّ مغلَّف.", status: "phase2" as const, audit: "السجلّ: consent.captured · الواسطة صوت" },
          { t: "تحقّق بكرامة", d: "المدقِّق يُراجع بنفس التسبيب الإلزاميّ — مسارات الصوت تحصل على نفس معيار التدقيق.", status: "live" as const, audit: "السجلّ: verification.recorded · المسار صوتيّ" },
          { t: "قراءة الحالة بصوت", d: "حالة الطلب متاحة بقراءة صوتيّة وبالرموز — التتبّع غير مشروط بالقراءة.", status: "phase2" as const, audit: "السجلّ: status.read · الواسطة مسجَّلة" },
        ],
        outcome: "إدخال يحفظ الكرامة للمستخدم الذي عادةً ما يُبنى النظام دونه — الإتاحة بنية تحتيّة، لا فكرة لاحقة.",
      },
    ],
    specFooter: {
      version: "RC-SCENARIOS · v1.0 · عرض",
      governance: "هذه السيناريوهات سرديّات توضيحيّة مُؤلَّفة لمساعدة المراجعين والمموِّلين والشركاء على المرور بنظام التشغيل من البداية للنهاية. الخطوات الحيّة تشير إلى أسطح منتج حقيقيّة اليوم. خطوات خارطة الطريق تشير إلى ورقات المواصفات المنشورة، ولن تُشحَن إلّا عندما تكون أنظمة الموافقة والتدقيق والمراجعة البشريّة جاهزة.",
      contact: "المراجعون الذين يطلبون جولة موجَّهة: راسلونا على demo@builderspalestine.com.",
    },
  },

  roadmap: {
    eyebrow: "خارطة طريق نحو معيار عالمي",
    title: "من غزّة وللخارج — مسار محطّات، لا توقّع.",
    sub: "كلّ مرحلة تُشحن حين تكون سابقتها تشغيليّة فعلاً في الميدان. ننشر محطّات، لا بيانات صحفيّة.",
    phaseLabel: "مرحلة",
    phases: [
      {
        n: "01",
        title: "الأصل · مبني وتشغيلي",
        status: "تعمل اليوم",
        live: true,
        bullets: [
          "بُنيت وتُشغَّل من داخل غزّة من قِبَل أناس داخل الاستجابة.",
          "توثيق مُحصَّن، RBAC حقيقيّ عبر 8 أدوار، سجلّ تدقيق غير قابل للتعديل.",
          "استقبال طلبات حقيقي مع تقييم فرز حيّ على كلّ تقديم.",
          "دليل خدمات عامّ مباشر — شركاء مؤسّسيّون فعّالون يمكن استكشافهم حسب المحافظة ونوع الخدمة.",
          "ثنائيّة اللغة من الطرف للطرف · العربيّة افتراضيّة بدعم RTL كامل.",
        ],
      },
      {
        n: "02",
        title: "تجارب إقليميّة · نشر مع شركاء",
        status: "قيد التخطيط",
        live: false,
        bullets: [
          "2 إلى 3 منظّمات مُدمَجة عبر واجهة الاعتراف.",
          "أوّل أحداث اعتراف عابرة للمنظّمات في عمليّات حقيقيّة.",
          "اختبار ميداني لصيغة رمز الموافقة مع مراجعة حوكمة من الشركاء.",
          "تدقيق إتاحة مستقلّ ودورة معالجة.",
        ],
      },
      {
        n: "03",
        title: "اعتراف عابر للأقاليم · مقياس فيدرالي",
        status: "ضمن الخارطة",
        live: false,
        bullets: [
          "اعتراف مُجزَّأ بالمنطقة عبر مسارح إنسانيّة متعدّدة.",
          "مراجعة أمنيّة مستقلّة (توافق SOC 2) واختبار اختراق بطرف ثالث.",
          "إقامة إقليميّة قابلة للتوصيل للالتزام بالولايات القضائيّة.",
          "معيار OpenAPI عام مع عمليّة توسيع محكومة.",
        ],
      },
      {
        n: "04",
        title: "مليون هويّة معترَف بها",
        status: "طموح بعيد المدى",
        live: false,
        bullets: [
          "مليون هويّة إنسانيّة موثَّقة عبر معيار عام محكوم.",
          "حوكمة مفتوحة للمؤسّسات المشاركة — لا قفل بمزوّد واحد.",
          "تغطية لغات ولهجات إقليميّة تتجاوز العربيّة والإنجليزيّة.",
          "معيار مفتوح دائم — الطبقة هي الصالح العام، لا المزوّد.",
        ],
      },
    ],
    note: "لن نضع علامة اكتمال على مرحلة إلّا حين تكون نتائجها مرئيّة وتشغيليّة. حتّى ذلك، كلّ ادّعاء مُصنَّف بصدق.",
  },
};

/* ============================================================ */
/* HOME — BuildersPalestine marketing surface                            */
/* ============================================================ */

export default function Protocol() {
  const ref = useReveal<HTMLDivElement>();
  const { language, isRtl } = useLanguage();
  const c: HomeContent = language === "ar" ? HOME_AR : HOME_EN;

  return (
    <div ref={ref} className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1}>
        <Hero c={c} isRtl={isRtl} />
        <EntryRouter c={c} />
        <OSLayerStrip c={c} isRtl={isRtl} />
        <SovereignSection />
        <IdentityJourney c={c} />
        <TrustBar c={c} />
        <ReviewerMap c={c} />
        <Mission c={c} />
        <Differentiation c={c} />
        <WhoItServes c={c} />
        <Pillars c={c} />
        <HumanitarianOS c={c} />
        <GlobalTrustLayer c={c} />
        <OSArchitectureMap c={c} isRtl={isRtl} />
        <GlobalReadiness c={c} />
        <EcosystemGateway />
        <HumanitarianSwift c={c} />
        <HowItWorks c={c} />
        <ServiceAccessGateway c={c} />
        <AccessibilitySection c={c} />
        <SecurityTrust c={c} />
        <AISection c={c} />
        <MultiRoleArchitecture c={c} />
        <DashboardsPreview c={c} />
        <InfraStack c={c} />
        <SysArch c={c} />
        <GovernanceLedger c={c} />
        <ScenarioWalkthroughs c={c} />
        <ExecReady c={c} />
        <Rollout c={c} />
        <PilotValue c={c} />
        <GlobalScale c={c} />
        <ImpactSection c={c} />
        <EcosystemSection />
        <WhyNow c={c} />
        <Roadmap c={c} />
        <HorizonDivider
          className="opacity-90"
          ariaLabel={isRtl ? "فاصل أفقي مستوحى من ساحل غزّة" : "Horizon divider inspired by Gaza's coastline"}
        />
        <OriginStory c={c} />
        <PartnerPathways c={c} isRtl={isRtl} />
        <PilotBrief c={c} />
        <Manifesto />
        <PartnerCTA c={c} isRtl={isRtl} />
      </main>
      <Footer />
    </div>
  );
}

type SP = { c: HomeContent };

/* ============================================================ */
/* 1 — Hero                                                       */
/* ============================================================ */

function Hero({ c, isRtl }: SP & { isRtl: boolean }) {
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 bg-grid bg-grid-fade pointer-events-none" />
      <GazaMotif
        variant="background"
        className="absolute inset-0 w-full h-full text-primary pointer-events-none opacity-30"
        ariaLabel={isRtl ? "خلفية فنّيّة مُستوحاة من ساحل غزّة" : "Art-directed motif inspired by Gaza's coastline"}
      />
      <div className="absolute -top-32 -left-32 w-[720px] h-[720px] rounded-full bg-primary/15 blur-[120px] halo pointer-events-none" />
      <div className="absolute top-[20%] right-[10%] w-[420px] h-[420px] rounded-full bg-amber-400/10 blur-[100px] halo pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-background pointer-events-none" />

      <div className="container mx-auto max-w-7xl px-5 lg:px-8 pt-20 lg:pt-28 pb-16 lg:pb-24 relative">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          {/* LEFT — editorial column */}
          <div className="lg:col-span-7 reveal">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-border bg-card/60 backdrop-blur-sm">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-75 animate-ping" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary" />
              </span>
              <span className="text-[11.5px] font-medium text-foreground tracking-wide">
                {c.hero.tag}
              </span>
            </div>

            <div
              className="mt-5 flex items-center gap-2.5 font-mono text-[10.5px] tracking-[0.28em] uppercase text-muted-foreground/80"
              dir="ltr"
              aria-label={isRtl ? "إحداثيّات المنشأ: غزّة، 31.5° شمال، 34.4° شرق" : "Origin coordinates: Gaza, 31.5°N, 34.4°E"}
            >
              <span>Gaza · 31.5°N · 34.4°E</span>
              <span className="h-px w-10 bg-border" aria-hidden="true" />
            </div>

            <h1 className="text-display-2 text-foreground mt-6 text-balance">
              {c.hero.titleA}{" "}
              <span className="bg-gradient-to-br from-primary to-primary/70 bg-clip-text text-transparent">
                {c.hero.titleB}
              </span>
            </h1>

            <p className="mt-7 text-lg lg:text-[1.2rem] text-foreground/75 leading-relaxed max-w-xl text-pretty">
              {c.hero.sub}
            </p>

            <div className="mt-7 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl">
              {[
                { n: "8", l: isRtl ? "أدوار وصول" : "Access roles" },
                { n: "5", l: isRtl ? "طبقات النظام" : "OS layers" },
                { n: "100%", l: isRtl ? "إجراءات مُدقَّقة" : "Audited actions" },
                { n: "AA", l: isRtl ? "WCAG 2.1" : "WCAG 2.1" },
              ].map((s) => (
                <div
                  key={s.l}
                  className="rounded-xl border border-primary/15 bg-card/70 backdrop-blur-sm px-3.5 py-2.5"
                >
                  <div className="font-display text-2xl font-bold text-primary leading-none">
                    {s.n}
                  </div>
                  <div className="mt-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                    {s.l}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <Link href="/partner">
                <Button
                  size="lg"
                  className="h-12 px-6 text-[14px] font-semibold gap-2 rounded-xl shadow-md w-full sm:w-auto"
                  data-testid="button-hero-partnership"
                >
                  {c.hero.ctaPartner}
                  <ArrowUpRight className={`h-4 w-4 ${isRtl ? "rotate-[-90deg]" : ""}`} />
                </Button>
              </Link>
              <a href="#operating-model" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 px-6 text-[14px] font-medium gap-2 rounded-xl bg-card/60 backdrop-blur-sm w-full sm:w-auto"
                  data-testid="button-hero-journey"
                >
                  {c.heroJourneyCta}
                  <ArrowRight className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} />
                </Button>
              </a>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-2 text-[12px] font-medium">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                <ShieldCheck className="h-3.5 w-3.5" />
                {c.hero.trust1}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                <Accessibility className="h-3.5 w-3.5" />
                {c.hero.trust2}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                <Globe2 className="h-3.5 w-3.5" />
                {c.hero.trust3}
              </span>
            </div>
          </div>

          {/* RIGHT — vertical identity anchor */}
          <div className="lg:col-span-5 reveal reveal-delay-1">
            <HeroIdentityCard c={c} isRtl={isRtl} />
          </div>
        </div>

        <HeroLiveTicker c={c} />
      </div>
    </section>
  );
}

function HeroIdentityCard({ c, isRtl }: SP & { isRtl: boolean }) {
  const topRows = c.preview.rows.slice(0, 3);
  const signals = [
    { l: c.preview.okConsent, icon: <ShieldCheck className="h-3.5 w-3.5" /> },
    { l: c.preview.okVoice, icon: <Mic className="h-3.5 w-3.5" /> },
    { l: c.preview.okImage, icon: <Eye className="h-3.5 w-3.5" /> },
  ];
  return (
    <div className="relative">
      <div
        aria-hidden="true"
        className="absolute -inset-x-4 -inset-y-3 rounded-[2rem] bg-gradient-to-br from-primary/10 via-transparent to-primary/5 blur-2xl pointer-events-none"
      />
      <div className="relative bg-card border border-card-border overflow-hidden rounded-2xl shadow-2xl shadow-primary/15 ring-1 ring-primary/10">
        <div className="px-5 py-3 border-b border-card-border bg-muted/40 flex items-center justify-between" dir="ltr">
          <div className="inline-flex items-center gap-2">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-75 animate-ping" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary" />
            </span>
            <span className="text-[10.5px] font-mono text-muted-foreground tracking-[0.18em] uppercase">
              {c.preview.url}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20">
            <CheckCircle2 className="h-3 w-3 text-primary" />
            <span className="text-[10px] font-medium text-primary tracking-wide">
              {c.preview.aiVerified}
            </span>
          </span>
        </div>

        <div className="p-7 lg:p-8">
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
              <ScanFace className="h-7 w-7 text-primary" />
            </div>
            <div className="min-w-0">
              <p className="text-[10.5px] font-medium text-muted-foreground uppercase tracking-[0.18em]">
                {c.preview.verifiedIdentity}
              </p>
              <p className="font-display text-xl font-semibold text-foreground mt-0.5 truncate">
                {c.preview.person}
              </p>
            </div>
          </div>

          <dl className="mt-6 space-y-3">
            {topRows.map((row) => (
              <div
                key={row.k}
                className="flex items-baseline justify-between gap-4 pb-2.5 border-b border-dashed border-border last:border-0 last:pb-0"
              >
                <dt className="text-[12px] text-muted-foreground">{row.k}</dt>
                <dd
                  className={`text-[12.5px] text-end ${
                    row.mono ? "font-mono text-primary" : "text-foreground"
                  } ${row.strong ? "font-semibold" : "font-medium"}`}
                  dir={row.mono ? "ltr" : undefined}
                >
                  {row.v}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 grid grid-cols-3 gap-1.5">
            {signals.map((s) => (
              <div
                key={s.l}
                className="rounded-lg border border-card-border bg-background/60 px-2 py-1.5 flex items-center gap-1.5 text-[10.5px] text-muted-foreground"
              >
                <span className="text-primary">{s.icon}</span>
                <span className="truncate">{s.l}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="px-7 lg:px-8 py-3 border-t border-card-border bg-muted/30 flex items-center justify-between">
          <span className="text-[10.5px] uppercase tracking-[0.18em] text-muted-foreground">
            {c.preview.networkLabel}
          </span>
          <span
            className="font-mono text-[10.5px] text-muted-foreground"
            dir="ltr"
            aria-hidden="true"
          >
            {isRtl ? "‎●‎ ●‎ ●‎" : "● ● ●"}
          </span>
        </div>
      </div>
    </div>
  );
}

type OSLayerKey = "identity" | "trust" | "access" | "intelligence" | "coordination" | "operating-model";

const OS_LAYER_META: Record<
  OSLayerKey,
  { code: string; en: string; ar: string; status: "live" | "roadmap" | "model" }
> = {
  identity: { code: "L01", en: "Identity", ar: "الهويّة", status: "live" },
  trust: { code: "L02", en: "Trust", ar: "الثقة", status: "live" },
  access: { code: "L03", en: "Access", ar: "الوصول", status: "live" },
  intelligence: { code: "L04", en: "Intelligence", ar: "الذكاء", status: "roadmap" },
  coordination: { code: "L05", en: "Coordination", ar: "التنسيق", status: "roadmap" },
  "operating-model": { code: "OS", en: "Operating model", ar: "نموذج التشغيل", status: "model" },
};

function OSLayerRibbon({ layer }: { layer: OSLayerKey }) {
  const { isRtl } = useLanguage();
  const meta = OS_LAYER_META[layer];
  const layerWord = isRtl ? "طبقة" : "Layer";
  const osWord = isRtl ? "نظام التشغيل" : "Humanitarian OS";
  const statusLabel =
    meta.status === "live"
      ? isRtl
        ? "متاح"
        : "Live"
      : meta.status === "roadmap"
        ? isRtl
          ? "خارطة"
          : "Roadmap"
        : isRtl
          ? "نموذج"
          : "Reference model";
  const statusClass =
    meta.status === "live"
      ? "bg-primary/15 text-primary"
      : meta.status === "roadmap"
        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
        : "bg-muted text-muted-foreground";
  const dot =
    meta.status === "live"
      ? "bg-primary"
      : meta.status === "roadmap"
        ? "bg-amber-500"
        : "bg-muted-foreground/60";
  return (
    <div className="reveal mb-5 flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card/70 backdrop-blur-sm px-2.5 py-1">
        <span className="font-mono text-[9.5px] tracking-[0.18em] text-muted-foreground uppercase">
          {osWord}
        </span>
        <span className="font-mono text-[9.5px] tracking-[0.18em] text-muted-foreground uppercase" dir="ltr">
          {meta.code}
        </span>
        <span className="h-1 w-1 rounded-full bg-border" aria-hidden="true" />
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-foreground">
          {layerWord} · {isRtl ? meta.ar : meta.en}
        </span>
      </span>
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider ${statusClass}`}
      >
        <span className={`h-1 w-1 rounded-full ${dot}`} aria-hidden="true" />
        {statusLabel}
      </span>
    </div>
  );
}

function OSLayerStrip({ c, isRtl }: SP & { isRtl: boolean }) {
  const s = c.osStrip;
  return (
    <section
      aria-label={s.eyebrow}
      className="relative border-y border-border bg-gradient-to-b from-muted/40 via-background to-background"
    >
      <div className="container mx-auto max-w-7xl px-5 lg:px-8 py-8 lg:py-10">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3 lg:gap-8 mb-6">
          <div>
            <p className="text-[10.5px] font-semibold text-primary uppercase tracking-[0.2em]">
              {s.eyebrow}
            </p>
            <h2 className="mt-2 font-display text-xl lg:text-2xl font-semibold tracking-tight text-foreground">
              {s.title}
            </h2>
          </div>
        </div>

        <ol
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 lg:gap-3"
          role="list"
        >
          {s.layers.map((layer, i) => {
            const isLive = layer.status === "live";
            return (
              <li key={layer.id}>
                <a
                  href={`#${layer.id}`}
                  data-testid={`os-layer-${layer.id}`}
                  className="group relative flex h-full flex-col gap-2 rounded-xl border border-border bg-card/70 backdrop-blur-sm px-3.5 py-3 transition-all hover:border-primary/40 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground"
                      dir="ltr"
                    >
                      L{String(i + 1).padStart(2, "0")}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider ${
                        isLive
                          ? "bg-primary/15 text-primary"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      <span
                        className={`h-1 w-1 rounded-full ${isLive ? "bg-primary" : "bg-amber-500"}`}
                        aria-hidden="true"
                      />
                      {isLive ? (isRtl ? "متاح" : "Live") : isRtl ? "خارطة" : "Roadmap"}
                    </span>
                  </div>
                  <p className="font-display text-[15px] font-semibold text-foreground leading-tight group-hover:text-primary transition-colors">
                    {layer.label}
                  </p>
                  <p className="text-[11.5px] text-muted-foreground leading-snug">
                    {layer.desc}
                  </p>
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function HeroPreview({ c }: SP) {
  const okItems = [
    { l: c.preview.okVoice, icon: <Mic className="h-3.5 w-3.5" /> },
    { l: c.preview.okImage, icon: <Eye className="h-3.5 w-3.5" /> },
    { l: c.preview.okConsent, icon: <ShieldCheck className="h-3.5 w-3.5" /> },
  ];
  const nodePositions = [
    { top: "10%", left: "10%" },
    { top: "10%", right: "10%" },
    { bottom: "12%", left: "4%" },
    { bottom: "12%", right: "4%" },
    { top: "44%", left: "0%" },
    { top: "44%", right: "0%" },
  ];
  return (
    <div className="surface-card overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-card-border bg-muted/40" dir="ltr">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-foreground/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-foreground/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-foreground/15" />
        </div>
        <div className="flex-1 flex justify-center">
          <div className="text-[11px] text-muted-foreground font-mono">{c.preview.url}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-0">
        <div className="p-7 lg:p-9 border-b lg:border-b-0 lg:border-e border-card-border">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
              <ScanFace className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-[0.16em]">
                {c.preview.verifiedIdentity}
              </p>
              <p className="font-display text-lg font-semibold text-foreground mt-0.5">
                {c.preview.person}
              </p>
            </div>
            <div className="ms-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 border border-primary/20">
              <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
              <span className="text-[11px] font-medium text-primary">{c.preview.aiVerified}</span>
            </div>
          </div>

          <dl className="mt-7 space-y-3.5">
            {c.preview.rows.map((row) => (
              <div
                key={row.k}
                className="flex items-baseline justify-between gap-4 pb-3 border-b border-dashed border-border last:border-0 last:pb-0"
              >
                <dt className="text-[12.5px] text-muted-foreground">{row.k}</dt>
                <dd
                  className={`text-[13px] text-end ${
                    row.mono ? "font-mono text-primary" : "text-foreground"
                  } ${row.strong ? "font-semibold" : "font-medium"}`}
                  dir={row.mono ? "ltr" : undefined}
                >
                  {row.v}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-6 grid grid-cols-3 gap-2">
            {okItems.map((s) => (
              <div
                key={s.l}
                className="rounded-lg border border-card-border bg-background/50 px-2.5 py-2 flex items-center gap-1.5 text-[11.5px] text-muted-foreground"
              >
                <span className="text-primary">{s.icon}</span>
                {s.l}
              </div>
            ))}
          </div>
        </div>

        <div className="p-7 lg:p-9 bg-muted/30 relative">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-[0.16em]">
            {c.preview.networkLabel}
          </p>
          <p className="font-display text-base font-semibold text-foreground mt-1">
            {c.preview.networkTitle}
          </p>

          <div className="mt-6 relative h-[220px]">
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="h-16 w-16 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-semibold shadow-lg shadow-primary/20">
                <Network className="h-7 w-7" />
              </div>
              {nodePositions.map((pos, i) => (
                <div
                  key={i}
                  className="absolute h-9 px-3 rounded-full bg-card border border-card-border flex items-center text-[11.5px] font-medium text-foreground shadow-sm"
                  style={pos as React.CSSProperties}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-primary me-2" />
                  {c.preview.nodes[i]}
                </div>
              ))}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <g stroke="hsl(var(--primary) / 0.25)" strokeWidth="0.4" fill="none">
                  <line x1="50" y1="50" x2="15" y2="15" />
                  <line x1="50" y1="50" x2="85" y2="15" />
                  <line x1="50" y1="50" x2="10" y2="85" />
                  <line x1="50" y1="50" x2="90" y2="85" />
                  <line x1="50" y1="50" x2="5" y2="50" />
                  <line x1="50" y1="50" x2="95" y2="50" />
                </g>
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================ */
/* Trust bar                                                      */
/* ============================================================ */

function TrustBar({ c }: SP) {
  return (
    <div className="border-y border-border bg-muted/30 py-5 overflow-hidden">
      <div
        className="flex w-full overflow-hidden"
        style={{
          maskImage: "linear-gradient(to right, transparent, black 10%, black 90%, transparent)",
          WebkitMaskImage:
            "linear-gradient(to right, transparent, black 10%, black 90%, transparent)",
        }}
      >
        <div className="marquee-track flex shrink-0 items-center gap-12 px-6 whitespace-nowrap">
          {[...c.trustbar, ...c.trustbar].map((p, i) => (
            <span
              key={i}
              className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground"
            >
              {p}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================ */
/* 2 — Mission                                                    */
/* ============================================================ */

function Mission({ c }: SP) {
  return (
    <Section id="mission">
      <div className="grid lg:grid-cols-12 gap-10 lg:gap-16">
        <div className="lg:col-span-5 reveal">
          <Eyebrow>{c.mission.eyebrow}</Eyebrow>
          <h2 className="mt-4 text-display-3 text-foreground text-balance">
            {c.mission.title}
          </h2>
        </div>
        <div className="lg:col-span-7 lg:pt-2 space-y-6 reveal reveal-delay-1">
          <p className="text-lg text-muted-foreground leading-relaxed text-pretty">{c.mission.p1}</p>
          <p className="text-lg text-muted-foreground leading-relaxed text-pretty">{c.mission.p2}</p>
          <div className="grid sm:grid-cols-3 gap-4 pt-4">
            {c.mission.metrics.map((m) => (
              <div key={m.l} className="border-s-2 border-primary/30 ps-4 py-1">
                <p className="font-display text-3xl font-semibold text-foreground">{m.k}</p>
                <p className="mt-1 text-[13px] text-muted-foreground leading-snug">{m.l}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}

/* ============================================================ */
/* 3 — Who It Serves                                              */
/* ============================================================ */

function WhoItServes({ c }: SP) {
  const icons = [
    <Users className="h-[18px] w-[18px]" />,
    <HeartPulse className="h-[18px] w-[18px]" />,
    <Baby className="h-[18px] w-[18px]" />,
    <Accessibility className="h-[18px] w-[18px]" />,
    <CircleDot className="h-[18px] w-[18px]" />,
    <Mic className="h-[18px] w-[18px]" />,
    <HandHeart className="h-[18px] w-[18px]" />,
    <Building2 className="h-[18px] w-[18px]" />,
  ];

  return (
    <Section id="who" className="bg-muted/30 border-y border-border">
      <SectionHead eyebrow={c.who.eyebrow} title={c.who.title} sub={c.who.sub} />
      <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {c.who.items.map((g, i) => (
          <article
            key={g.title}
            className={`surface-card p-6 group hover:-translate-y-0.5 transition-transform reveal ${
              i % 4 === 1 ? "reveal-delay-1" : i % 4 === 2 ? "reveal-delay-2" : i % 4 === 3 ? "reveal-delay-3" : ""
            }`}
          >
            <div className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center text-primary">
              {icons[i]}
            </div>
            <h3 className="mt-4 font-display text-[17px] font-semibold text-foreground leading-tight">
              {g.title}
            </h3>
            <p className="mt-2 text-[13.5px] text-muted-foreground leading-relaxed">{g.copy}</p>
          </article>
        ))}
      </div>
    </Section>
  );
}

/* ============================================================ */
/* 4 — Core Product Pillars                                       */
/* ============================================================ */

function Pillars({ c }: SP) {
  const icons = [
    <KeyRound className="h-5 w-5" />,
    <ScanFace className="h-5 w-5" />,
    <Lock className="h-5 w-5" />,
    <Accessibility className="h-5 w-5" />,
    <Activity className="h-5 w-5" />,
    <Globe2 className="h-5 w-5" />,
  ];
  const numbers = ["01", "02", "03", "04", "05", "06"];
  return (
    <Section id="access">
      <OSLayerRibbon layer="access" />
      <SectionHead eyebrow={c.pillars.eyebrow} title={c.pillars.title} sub={c.pillars.sub} />
      <div className="mt-14 grid lg:grid-cols-2 gap-4">
        {c.pillars.items.map((p, i) => (
          <article
            key={p.title}
            className={`surface-card p-7 lg:p-8 group reveal ${i % 2 ? "reveal-delay-1" : ""}`}
          >
            <div className="flex items-start gap-5">
              <div className="hidden sm:flex h-11 w-11 rounded-xl bg-primary/8 border border-primary/15 items-center justify-center text-primary shrink-0">
                {icons[i]}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-[11px] tracking-widest text-primary">
                    {numbers[i]}
                  </span>
                  <h3 className="font-display text-[19px] lg:text-[21px] font-semibold text-foreground leading-tight">
                    {p.title}
                  </h3>
                </div>
                <p className="mt-3 text-[14px] text-muted-foreground leading-relaxed">{p.copy}</p>
                <p className="mt-4 text-[12px] text-muted-foreground/80 font-mono" dir="ltr">{p.meta}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </Section>
  );
}

/* ============================================================ */
/* 5 — How It Works                                               */
/* ============================================================ */

function HowItWorks({ c }: SP) {
  const numbers = ["01", "02", "03", "04", "05", "06"];
  return (
    <Section id="how" className="bg-muted/30 border-y border-border">
      <SectionHead eyebrow={c.how.eyebrow} title={c.how.title} sub={c.how.sub} />
      <ol className="mt-14 grid md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
        {c.how.steps.map((s, i) => (
          <li
            key={s.t}
            className={`relative reveal ${i % 3 === 1 ? "reveal-delay-1" : i % 3 === 2 ? "reveal-delay-2" : ""}`}
          >
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] tracking-widest text-primary">
                {numbers[i]}
              </span>
              <div className="flex-1 h-px bg-border" />
            </div>
            <h3 className="mt-3 font-display text-[18px] font-semibold text-foreground leading-snug">
              {s.t}
            </h3>
            <p className="mt-2 text-[14px] text-muted-foreground leading-relaxed">{s.d}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/* ============================================================ */
/* 6 — Accessibility                                              */
/* ============================================================ */

function AccessibilitySection({ c }: SP) {
  const icons = [
    <Mic className="h-4 w-4" />,
    <Eye className="h-4 w-4" />,
    <Hand className="h-4 w-4" />,
    <Accessibility className="h-4 w-4" />,
    <Wifi className="h-4 w-4" />,
    <Users className="h-4 w-4" />,
  ];

  return (
    <Section id="accessibility">
      <div className="grid lg:grid-cols-12 gap-12 items-start">
        <div className="lg:col-span-5 lg:sticky lg:top-28 reveal">
          <Eyebrow>{c.accessibility.eyebrow}</Eyebrow>
          <h2 className="mt-4 text-display-3 text-foreground text-balance">
            {c.accessibility.title}
          </h2>
          <p className="mt-6 text-lg text-muted-foreground leading-relaxed text-pretty">
            {c.accessibility.p}
          </p>
          <div className="mt-7 inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-primary/30 bg-primary/8 text-primary text-[12px] font-medium">
            <ShieldCheck className="h-3.5 w-3.5" />
            {c.accessibility.badge}
          </div>
        </div>

        <div className="lg:col-span-7 reveal reveal-delay-1">
          <div className="surface-card p-2.5">
            <div className="rounded-xl bg-muted/30 p-7 lg:p-8">
              <div className="flex items-center gap-3 mb-6">
                <span className="h-7 w-7 rounded-md bg-primary/10 border border-primary/20 flex items-center justify-center">
                  <Mic className="h-3.5 w-3.5 text-primary" />
                </span>
                <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-[0.16em]">
                  {c.accessibility.voiceLabel}
                </p>
              </div>
              <p className="font-display text-2xl text-foreground leading-snug" dir="rtl">
                {c.accessibility.voiceQuoteAr}
              </p>
              <p className="text-sm text-muted-foreground mt-2 italic" dir="ltr">
                {c.accessibility.voiceQuoteEn}
              </p>
              <div className="mt-6 grid grid-cols-3 gap-1 h-12 items-end">
                {[16, 30, 22, 44, 38, 64, 52, 30, 18, 28, 40, 22, 12, 26, 34].map((h, i) => (
                  <span key={i} className="rounded-sm bg-primary/60" style={{ height: `${h}%` }} />
                ))}
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-2">
                {c.accessibility.pills.map((p) => (
                  <Pill key={p}>{p}</Pill>
                ))}
                <Pill tone="primary">{c.accessibility.pillReady}</Pill>
              </div>
            </div>
          </div>

          <ul className="mt-6 grid sm:grid-cols-2 gap-3">
            {c.accessibility.features.map((f, i) => (
              <li
                key={f.t}
                className="flex items-start gap-3 p-4 rounded-xl border border-card-border bg-card"
              >
                <span className="h-8 w-8 rounded-lg bg-primary/8 text-primary flex items-center justify-center shrink-0">
                  {icons[i]}
                </span>
                <div>
                  <p className="text-[13.5px] font-semibold text-foreground">{f.t}</p>
                  <p className="text-[12.5px] text-muted-foreground leading-snug">{f.d}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}

/* ============================================================ */
/* 7 — Security & Trust                                           */
/* ============================================================ */

function SecurityTrust({ c }: SP) {
  const icons = [
    <Lock className="h-4 w-4" />,
    <KeyRound className="h-4 w-4" />,
    <ShieldCheck className="h-4 w-4" />,
    <CloudCog className="h-4 w-4" />,
    <Database className="h-4 w-4" />,
    <Eye className="h-4 w-4" />,
  ];
  return (
    <Section id="security" className="bg-muted/30 border-y border-border">
      <SectionHead eyebrow={c.security.eyebrow} title={c.security.title} sub={c.security.sub} />
      <div className="mt-14 grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {c.security.items.map((it, i) => (
          <article
            key={it.t}
            className={`surface-card p-6 reveal ${i % 3 === 1 ? "reveal-delay-1" : i % 3 === 2 ? "reveal-delay-2" : ""}`}
          >
            <div className="flex items-center gap-3">
              <span className="h-8 w-8 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center text-primary">
                {icons[i]}
              </span>
              <h3 className="font-display text-[16px] font-semibold text-foreground">{it.t}</h3>
            </div>
            <p className="mt-3 text-[13.5px] text-muted-foreground leading-relaxed">{it.d}</p>
          </article>
        ))}
      </div>
      <p className="mt-10 text-center text-xs text-muted-foreground max-w-2xl mx-auto reveal">
        {c.security.note}
      </p>
    </Section>
  );
}

/* ============================================================ */
/* 8 — AI-First Innovation                                        */
/* ============================================================ */

function AiZone({
  n,
  label,
  eyebrow,
  title,
  sub,
  size = "md",
}: {
  n: number;
  label: string;
  eyebrow?: string;
  title: string;
  sub?: string;
  size?: "md" | "sm";
}) {
  const titleClass =
    size === "sm"
      ? "font-display text-[20px] md:text-[22px] font-semibold text-foreground text-balance"
      : "font-display text-[22px] md:text-[26px] font-semibold text-foreground text-balance";
  return (
    <div className="reveal">
      <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-muted-foreground/80">
        <span className="text-primary">§{String(n).padStart(2, "0")}</span> · {label}
        {eyebrow ? <span className="ms-2 text-muted-foreground/60">· {eyebrow}</span> : null}
      </p>
      <h3 className={`mt-2 ${titleClass}`}>{title}</h3>
      {sub ? (
        <p className="mt-2 text-[14px] text-muted-foreground max-w-3xl">{sub}</p>
      ) : null}
    </div>
  );
}

function AISection({ c }: SP) {
  const ai = c.ai;
  const sec = ai.spec.labels.sectionLabel;
  const specMeta = [
    { k: ai.spec.labels.system, v: ai.spec.systemId, mono: true },
    { k: ai.spec.labels.version, v: ai.spec.version, mono: true },
    { k: ai.spec.labels.status, v: ai.spec.status },
    { k: ai.spec.labels.layer, v: ai.spec.layer, mono: true },
    { k: ai.spec.labels.origin, v: ai.spec.origin },
    { k: ai.spec.labels.classification, v: ai.spec.classification },
  ];
  const dotsBg: React.CSSProperties = {
    backgroundImage:
      "radial-gradient(hsl(var(--border) / 0.6) 1px, transparent 1px)",
    backgroundSize: "20px 20px",
  };
  return (
    <Section
      id="intelligence"
      className="bg-muted/40 border-y-2 border-border relative overflow-hidden"
    >
      <div
        className="absolute inset-0 opacity-[0.45] pointer-events-none"
        style={dotsBg}
        aria-hidden="true"
      />
      <div className="relative">
        <OSLayerRibbon layer="intelligence" />

        {/* Spec sheet header */}
        <div className="reveal rounded-xl border border-border bg-background/80 backdrop-blur-sm p-4 md:p-5 mb-10">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
            <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-muted-foreground">
              <span className="text-primary">●</span> {ai.spec.systemId} ·{" "}
              <span className="text-foreground">{ai.spec.version}</span> · {ai.spec.status}
            </p>
            <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-muted-foreground/70">
              {ai.spec.layer}
            </p>
          </div>
          <dl className="mt-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-3">
            {specMeta.map((m) => (
              <div key={m.k}>
                <dt className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-muted-foreground/70">
                  {m.k}
                </dt>
                <dd className={`mt-0.5 text-[12px] text-foreground ${m.mono ? "font-mono" : ""}`}>
                  {m.v}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="reveal">
          <Eyebrow>{ai.eyebrow}</Eyebrow>
          <h2 className="mt-4 text-display-3 text-foreground text-balance">
            {ai.title}
          </h2>
          <p className="mt-6 text-lg text-muted-foreground leading-relaxed text-pretty max-w-3xl">
            {ai.p}
          </p>
          <div className="mt-7 flex flex-wrap gap-2">
            {ai.pills.map((p, i) => (
              <Pill key={p} tone={i === 0 ? "primary" : "default"}>
                {p}
              </Pill>
            ))}
          </div>
        </div>

        {/* §01 — Capability framework */}
        <div className="mt-16">
          <AiZone
            n={1}
            label={sec}
            eyebrow={ai.framework.eyebrow}
            title={ai.framework.title}
            sub={ai.framework.sub}
          />
        </div>
        <div className="mt-6 grid md:grid-cols-2 gap-3">
          {ai.items.map((cap, i) => {
            const isLive = cap.status === "live";
            return (
              <article
                key={cap.t}
                className={`surface-card p-5 reveal ${i % 2 ? "reveal-delay-1" : ""}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-6 w-6 rounded-md bg-primary/10 text-primary flex items-center justify-center font-mono text-[10px] font-semibold shrink-0">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <h3 className="font-display text-[15.5px] font-semibold text-foreground">
                      {cap.t}
                    </h3>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.08em] flex-shrink-0 ${
                      isLive
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        : "bg-muted text-muted-foreground border-dashed border-border"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${isLive ? "bg-emerald-500" : "bg-muted-foreground/60"}`}
                      aria-hidden="true"
                    />
                    {isLive ? ai.statusLive : ai.statusRoadmap}
                  </span>
                </div>
                <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed text-pretty">
                  {cap.d}
                </p>
                <p className="mt-2.5 text-[11.5px] text-muted-foreground/80">
                  <span className="uppercase tracking-[0.1em]">{ai.forLabel}</span>{" "}
                  <span className="text-foreground/80">{cap.who}</span>
                </p>
              </article>
            );
          })}
        </div>

        {/* §02 — AI flow with oversight */}
        <div className="mt-16">
          <AiZone n={2} label={sec} title={ai.flow.title} sub={ai.flow.sub} />
        </div>
        <ol className="mt-6 space-y-3">
          {ai.flow.steps.map((step, i) => {
            const isLive = step.status === "live";
            return (
              <li key={step.t} className="reveal">
                <article className="rounded-xl border border-border bg-background p-4 md:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-9 w-9 rounded-md bg-primary/10 text-primary flex items-center justify-center font-mono text-[12px] font-semibold">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground/70">
                          {ai.flow.stepLabel} {String(i + 1).padStart(2, "0")}
                        </p>
                        <h4 className="font-display text-[15px] font-semibold text-foreground">
                          {step.t}
                        </h4>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                        isLive
                          ? "border-primary/30 bg-primary/10 text-primary"
                          : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      <span
                        className={`h-1 w-1 rounded-full ${isLive ? "bg-primary" : "bg-amber-500"}`}
                        aria-hidden="true"
                      />
                      {isLive ? ai.statusLive : ai.statusRoadmap}
                    </span>
                  </div>
                  <p className="mt-3 text-[13px] text-muted-foreground leading-relaxed">
                    {step.d}
                  </p>
                  <div className="mt-4 grid sm:grid-cols-2 gap-2.5">
                    <div className="rounded-md border border-primary/20 bg-primary/5 p-3">
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-primary">
                        <Sparkles className="inline-block h-3 w-3 me-1 -mt-0.5" aria-hidden="true" />
                        {ai.flow.assistLabel}
                      </p>
                      <p className="mt-1 text-[12.5px] text-foreground/85">{step.assist}</p>
                    </div>
                    <div className="rounded-md border border-border bg-muted/40 p-3">
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-muted-foreground">
                        <ShieldCheck className="inline-block h-3 w-3 me-1 -mt-0.5" aria-hidden="true" />
                        {ai.flow.humanLabel}
                      </p>
                      <p className="mt-1 text-[12.5px] text-foreground/85">{step.human}</p>
                    </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
        <p className="mt-4 text-[12.5px] text-muted-foreground italic max-w-3xl reveal">
          {ai.flow.footnote}
        </p>

        {/* §03 — Live triage proof */}
        <div className="mt-16">
          <AiZone n={3} label={sec} title={ai.proofTitle} sub={ai.proofSub} size="sm" />
        </div>
        <div className="mt-5 reveal">
          <TriagePreview />
        </div>

        {/* §04 — Human + AI oversight */}
        <div className="mt-16">
          <AiZone
            n={4}
            label={sec}
            eyebrow={ai.oversight.eyebrow}
            title={ai.oversight.title}
            sub={ai.oversight.sub}
          />
        </div>
        <div className="mt-6 grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          {ai.oversight.principles.map((p, i) => (
            <article
              key={p.t}
              className={`surface-card p-5 reveal ${i % 3 === 1 ? "reveal-delay-1" : i % 3 === 2 ? "reveal-delay-2" : ""}`}
            >
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <h4 className="font-display text-[14.5px] font-semibold text-foreground">{p.t}</h4>
              </div>
              <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed text-pretty">
                {p.d}
              </p>
            </article>
          ))}
        </div>

        {/* §05 — Voice + accessibility */}
        <div className="mt-16">
          <AiZone
            n={5}
            label={sec}
            eyebrow={ai.voice.eyebrow}
            title={ai.voice.title}
            sub={ai.voice.sub}
          />
        </div>
        <div className="mt-6 grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          {ai.voice.capabilities.map((cap, i) => {
            const isLive = cap.status === "live";
            return (
              <article
                key={cap.t}
                className={`surface-card p-5 reveal ${i % 3 === 1 ? "reveal-delay-1" : i % 3 === 2 ? "reveal-delay-2" : ""}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <h4 className="font-display text-[14px] font-semibold text-foreground">{cap.t}</h4>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider flex-shrink-0 ${
                      isLive
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {isLive ? ai.statusLive : ai.statusRoadmap}
                  </span>
                </div>
                <p className="mt-2 text-[12.5px] text-muted-foreground leading-relaxed text-pretty">
                  {cap.d}
                </p>
              </article>
            );
          })}
        </div>
        <p className="mt-4 text-[12.5px] text-muted-foreground italic max-w-3xl reveal">
          {ai.voice.note}
        </p>

        {/* §06 — Risk + duplicate intelligence */}
        <div className="mt-16">
          <AiZone
            n={6}
            label={sec}
            eyebrow={ai.risk.eyebrow}
            title={ai.risk.title}
            sub={ai.risk.sub}
          />
        </div>
        <div className="mt-6 grid md:grid-cols-2 gap-3">
          {ai.risk.signals.map((s, i) => (
            <article
              key={s.t}
              className={`surface-card p-5 reveal ${i % 2 ? "reveal-delay-1" : ""}`}
            >
              <h4 className="font-display text-[14.5px] font-semibold text-foreground">{s.t}</h4>
              <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed">{s.d}</p>
            </article>
          ))}
        </div>
        <div className="mt-4 reveal rounded-md border border-amber-500/30 bg-amber-500/5 p-4">
          <p className="text-[12.5px] text-foreground/85 leading-relaxed">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300 me-2">
              guardrail
            </span>
            {ai.risk.guardrail}
          </p>
        </div>

        {/* §07 — AI for operations */}
        <div className="mt-16">
          <AiZone
            n={7}
            label={sec}
            eyebrow={ai.ops.eyebrow}
            title={ai.ops.title}
            sub={ai.ops.sub}
          />
        </div>
        <div className="mt-6 grid md:grid-cols-2 lg:grid-cols-4 gap-3">
          {ai.ops.surfaces.map((s, i) => (
            <article
              key={s.actor}
              className={`surface-card p-5 reveal ${i % 2 ? "reveal-delay-1" : ""}`}
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground/70">
                {s.role}
              </p>
              <h4 className="mt-1 font-display text-[14.5px] font-semibold text-foreground">
                {s.actor}
              </h4>
              <p className="mt-3 text-[12.5px] text-muted-foreground leading-relaxed">{s.value}</p>
            </article>
          ))}
        </div>

        {/* §08 — Analytics + impact intelligence */}
        <div className="mt-16">
          <AiZone
            n={8}
            label={sec}
            eyebrow={ai.analytics.eyebrow}
            title={ai.analytics.title}
            sub={ai.analytics.sub}
          />
        </div>
        <div className="mt-6 grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          {ai.analytics.indicators.map((ind, i) => {
            const isLive = ind.status === "live";
            return (
              <article
                key={ind.l}
                className={`surface-card p-5 reveal ${i % 3 === 1 ? "reveal-delay-1" : i % 3 === 2 ? "reveal-delay-2" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-display text-[14px] font-semibold text-foreground">{ind.l}</h4>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider flex-shrink-0 ${
                      isLive
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {isLive ? ai.statusLive : ai.statusRoadmap}
                  </span>
                </div>
                <p className="mt-2 text-[12.5px] text-muted-foreground leading-relaxed">{ind.d}</p>
              </article>
            );
          })}
        </div>
        <p className="mt-4 text-[12.5px] text-muted-foreground italic max-w-3xl reveal">
          {ai.analytics.note}
        </p>

        {/* §09 — Differentiation */}
        <div className="mt-16">
          <AiZone
            n={9}
            label={sec}
            eyebrow={ai.differentiation.eyebrow}
            title={ai.differentiation.title}
            sub={ai.differentiation.sub}
          />
        </div>
        <div className="mt-6 grid md:grid-cols-2 gap-4">
          <article className="surface-card p-5 reveal border-destructive/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {ai.differentiation.notLabel}
            </p>
            <ul className="mt-4 space-y-2.5">
              {ai.differentiation.notList.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-[13.5px] text-muted-foreground leading-relaxed"
                >
                  <XCircle className="h-4 w-4 text-destructive/70 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
          <article className="surface-card p-5 reveal reveal-delay-1 border-primary/30">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              {ai.differentiation.isLabel}
            </p>
            <ul className="mt-4 space-y-2.5">
              {ai.differentiation.isList.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-[13.5px] text-foreground leading-relaxed"
                >
                  <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>

        {/* Spec footer */}
        <div className="mt-12 reveal rounded-xl border border-border bg-background/80 backdrop-blur-sm p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
            <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-muted-foreground">
              <span className="text-primary">●</span> {ai.specFooter.version}
            </p>
            <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-muted-foreground/70">
              {ai.spec.layer} · {ai.spec.classification}
            </p>
          </div>
          <p className="mt-4 text-[13px] text-muted-foreground leading-relaxed max-w-3xl">
            {ai.specFooter.governance}
          </p>
          <p className="mt-3 text-[12.5px] text-foreground/80 leading-relaxed">
            {ai.specFooter.contact}
          </p>
        </div>
      </div>
    </Section>
  );
}

/* ============================================================ */
/* 9 — Dashboards Preview                                         */
/* ============================================================ */

function DashboardsPreview({ c }: SP) {
  return (
    <Section id="dashboards" className="bg-muted/30 border-y border-border">
      <SectionHead
        eyebrow={c.dashboards.eyebrow}
        title={c.dashboards.title}
        sub={c.dashboards.sub}
      />
      <div className="mt-14 grid md:grid-cols-2 gap-5">
        {c.dashboards.items.map((d, i) => (
          <article
            key={d.title}
            className={`surface-card overflow-hidden reveal ${i % 2 ? "reveal-delay-1" : ""}`}
          >
            <div className="p-6 border-b border-card-border bg-muted/40 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-[0.16em]">
                  {d.subtitle}
                </p>
                <h3 className="font-display text-lg font-semibold text-foreground mt-0.5">
                  {d.title}
                  {c.dashboards.dashboardSuffix ? ` ${c.dashboards.dashboardSuffix}` : ""}
                </h3>
              </div>
              <Layers className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="p-6 space-y-4">
              {d.kpis.map((k) => (
                <div
                  key={k.l}
                  className="flex items-baseline justify-between border-b border-dashed border-border pb-3 last:border-0 last:pb-0"
                >
                  <span className="text-[12.5px] text-muted-foreground">{k.l}</span>
                  <span
                    className={`text-[13px] font-medium text-foreground ${
                      k.mono ? "font-mono text-primary" : ""
                    }`}
                    dir={k.mono ? "ltr" : undefined}
                  >
                    {k.v}
                  </span>
                </div>
              ))}
              <div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1.5">
                  <span>{c.dashboards.throughput}</span>
                  <span>{d.bar}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all"
                    style={{ width: `${d.bar}%` }}
                  />
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </Section>
  );
}

/* ============================================================ */
/* 10 — Global Scale                                              */
/* ============================================================ */

function GlobalScale({ c }: SP) {
  const blockIcons = [<Cpu />, <Network />, <CloudCog />];
  return (
    <Section id="scale">
      <SectionHead eyebrow={c.scale.eyebrow} title={c.scale.title} sub={c.scale.sub} />
      <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {c.scale.stats.map((s, i) => (
          <div
            key={s.l}
            className={`reveal ${i % 4 === 1 ? "reveal-delay-1" : i % 4 === 2 ? "reveal-delay-2" : i % 4 === 3 ? "reveal-delay-3" : ""}`}
          >
            <p className="font-display text-5xl lg:text-6xl font-semibold tracking-tightest text-foreground">
              {s.v}
            </p>
            <p className="mt-2 text-[13.5px] font-semibold text-foreground">{s.l}</p>
            <p className="mt-1 text-[12.5px] text-muted-foreground leading-snug">{s.d}</p>
          </div>
        ))}
      </div>

      <div className="mt-14 grid lg:grid-cols-3 gap-4">
        {c.scale.blocks.map((b, i) => (
          <div key={b.t} className="surface-card p-6">
            <span className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/15 text-primary flex items-center justify-center">
              {React.cloneElement(blockIcons[i] as React.ReactElement, {
                className: "h-[18px] w-[18px]",
              } as React.HTMLAttributes<SVGElement>)}
            </span>
            <h3 className="mt-4 font-display text-[16.5px] font-semibold text-foreground">{b.t}</h3>
            <p className="mt-1.5 text-[13.5px] text-muted-foreground leading-relaxed">{b.d}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ============================================================ */
/* 11 — Impact / Outcomes                                         */
/* ============================================================ */

function ImpactSection({ c }: SP) {
  return (
    <Section id="impact" className="bg-muted/30 border-y border-border">
      <SectionHead eyebrow={c.impact.eyebrow} title={c.impact.title} sub={c.impact.sub} />
      <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {c.impact.kpis.map((k, i) => (
          <article
            key={k.l}
            className={`surface-card p-7 reveal ${i % 3 === 1 ? "reveal-delay-1" : i % 3 === 2 ? "reveal-delay-2" : ""}`}
          >
            <p className="font-display text-4xl font-semibold tracking-tight text-foreground">
              {k.v}
            </p>
            <p className="mt-2 text-[14px] font-semibold text-foreground">{k.l}</p>
            <p className="mt-1 text-[13px] text-muted-foreground leading-relaxed">{k.d}</p>
          </article>
        ))}
      </div>
    </Section>
  );
}

/* ============================================================ */
/* 12 — Origin Story (Gaza)                                       */
/* ============================================================ */

function OriginStory({ c }: SP) {
  return (
    <Section id="origin">
      <div className="relative max-w-4xl mx-auto reveal">
        <Quote className="h-10 w-10 text-primary/30 mb-6" />
        <p className="font-display text-3xl lg:text-4xl text-foreground leading-snug tracking-tight text-balance">
          {c.origin.quote}
        </p>
        <p className="mt-7 text-lg text-muted-foreground leading-relaxed text-pretty">
          {c.origin.p1}
        </p>
        <p className="mt-5 text-lg text-muted-foreground leading-relaxed text-pretty">
          {c.origin.p2}
        </p>
        <div className="mt-10 flex items-center gap-4">
          <div className="h-px flex-1 bg-border" />
          <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
            {c.origin.footnote}
          </span>
          <div className="h-px flex-1 bg-border" />
        </div>
      </div>
    </Section>
  );
}

/* ============================================================ */
/* 13 — Partner CTA + Form                                        */
/* ============================================================ */

function PartnerCTA({ c, isRtl }: SP & { isRtl: boolean }) {
  const [form, setForm] = useState({
    organization: "",
    name: "",
    email: "",
    role: "ngo",
    message: "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = {
    organization: useId(),
    name: useId(),
    email: useId(),
    role: useId(),
    message: useId(),
    error: useId(),
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.organization.trim() || !form.email.trim() || !form.name.trim()) {
      setError(c.partner.errorRequired);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setError(c.partner.errorEmail);
      return;
    }
    setSubmitted(true);
  };

  return (
    <Section id="partner">
      <div className="grid lg:grid-cols-12 gap-12 items-start">
        <div className="lg:col-span-5 reveal">
          <Eyebrow>{c.partner.eyebrow}</Eyebrow>
          <h2 className="mt-4 text-display-3 text-foreground text-balance">
            {c.partner.title}
          </h2>
          <p className="mt-6 text-lg text-muted-foreground leading-relaxed text-pretty">
            {c.partner.p}
          </p>
          <ul className="mt-8 space-y-3 text-[14px] text-foreground">
            {c.partner.bullets.map((b) => (
              <li key={b} className="flex items-start gap-3">
                <CheckCircle2 className="h-[18px] w-[18px] text-primary shrink-0 mt-0.5" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7 reveal reveal-delay-1">
          <div className="surface-card p-7 lg:p-9">
            {submitted ? (
              <div className="text-center py-6">
                <div className="h-14 w-14 mx-auto rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                  <CheckCircle2 className="h-7 w-7 text-primary" />
                </div>
                <h3 className="mt-5 font-display text-2xl font-semibold text-foreground">
                  {c.partner.successTitle}
                </h3>
                <p className="mt-2 text-[14.5px] text-muted-foreground max-w-md mx-auto leading-relaxed">
                  {c.partner.successMsg(form.name.split(" ")[0])}
                </p>
                <Button
                  variant="outline"
                  className="mt-7 h-10"
                  onClick={() => {
                    setSubmitted(false);
                    setForm({ organization: "", name: "", email: "", role: "ngo", message: "" });
                  }}
                >
                  {c.partner.submitAnother}
                </Button>
              </div>
            ) : (
              <form onSubmit={onSubmit} className="space-y-5" noValidate>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label={c.partner.fields.organization} required htmlFor={ids.organization}>
                    <Input
                      id={ids.organization}
                      value={form.organization}
                      onChange={(e) => setForm((f) => ({ ...f, organization: e.target.value }))}
                      placeholder={c.partner.fields.organizationPh}
                      className="h-11"
                      autoComplete="organization"
                      required
                      data-testid="input-organization"
                    />
                  </Field>
                  <Field label={c.partner.fields.name} required htmlFor={ids.name}>
                    <Input
                      id={ids.name}
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder={c.partner.fields.namePh}
                      className="h-11"
                      autoComplete="name"
                      required
                      data-testid="input-name"
                    />
                  </Field>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label={c.partner.fields.email} required htmlFor={ids.email}>
                    <Input
                      id={ids.email}
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder={c.partner.fields.emailPh}
                      className="h-11"
                      dir="ltr"
                      autoComplete="email"
                      required
                      data-testid="input-email"
                    />
                  </Field>
                  <Field label={c.partner.fields.role} htmlFor={ids.role}>
                    <select
                      id={ids.role}
                      value={form.role}
                      onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                      className="h-11 w-full rounded-md border border-input bg-background px-3 text-[14px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                      data-testid="select-role"
                    >
                      <option value="ngo">{c.partner.roleOptions.ngo}</option>
                      <option value="un">{c.partner.roleOptions.un}</option>
                      <option value="donor">{c.partner.roleOptions.donor}</option>
                      <option value="gov">{c.partner.roleOptions.gov}</option>
                      <option value="volunteer">{c.partner.roleOptions.volunteer}</option>
                      <option value="research">{c.partner.roleOptions.research}</option>
                    </select>
                  </Field>
                </div>

                <Field
                  label={c.partner.fields.message}
                  hint={c.partner.fields.messageHint}
                  htmlFor={ids.message}
                >
                  <Textarea
                    id={ids.message}
                    value={form.message}
                    onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                    rows={5}
                    className="resize-none"
                    placeholder={c.partner.fields.messagePh}
                    data-testid="input-message"
                  />
                </Field>

                {error && (
                  <p id={ids.error} className="text-[13px] text-destructive" role="alert">
                    {error}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
                  <p className="text-[12px] text-muted-foreground max-w-xs leading-snug">
                    {c.partner.consent}
                  </p>
                  <Button
                    type="submit"
                    className="h-11 px-5 gap-2 shrink-0 rounded-xl"
                    data-testid="button-submit-partnership"
                  >
                    {c.partner.submit}
                    <ArrowUpRight className={`h-4 w-4 ${isRtl ? "rotate-[-90deg]" : ""}`} />
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </Section>
  );
}

/* ============================================================ */
/* Shared layout primitives                                       */
/* ============================================================ */

function Section({
  id,
  className = "",
  children,
}: {
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={`py-14 lg:py-20 px-5 lg:px-8 ${className}`}>
      <div className="container mx-auto max-w-7xl">{children}</div>
    </section>
  );
}

/* ============================================================ */
/* Differentiation — what BuildersPalestine is NOT, and what it IS       */
/* ============================================================ */

function Differentiation({ c }: SP) {
  return (
    <Section id="differentiation" className="bg-muted/30 border-y border-border">
      <SectionHead eyebrow={c.differentiation.eyebrow} title={c.differentiation.title} sub={c.differentiation.sub} />
      <div className="mt-12 grid md:grid-cols-2 gap-3">
        {c.differentiation.items.map((row, i) => (
          <article
            key={row.not}
            className={`surface-card overflow-hidden reveal ${i % 2 ? "reveal-delay-1" : ""}`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2">
              <div className="p-5 border-b sm:border-b-0 sm:border-e border-card-border bg-muted/40">
                <div className="flex items-center gap-2 mb-2">
                  <XCircle className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {c.differentiation.notLabel}
                  </span>
                </div>
                <p className="text-[14px] text-muted-foreground leading-relaxed line-through decoration-muted-foreground/40">
                  {row.not}
                </p>
              </div>
              <div className="p-5">
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-primary">
                    {c.differentiation.isLabel}
                  </span>
                </div>
                <p className="text-[14px] text-foreground leading-relaxed font-medium">
                  {row.is}
                </p>
              </div>
            </div>
          </article>
        ))}
      </div>
      <p className="mt-8 text-center text-xs text-muted-foreground max-w-2xl mx-auto reveal">
        {c.differentiation.disclosure}
      </p>
    </Section>
  );
}

/* ============================================================ */
/* HumanitarianOS — six-layer architecture stack                 */
/* ============================================================ */

function HumanitarianOS({ c }: SP) {
  const layerIcons = [Sparkles, Workflow, Building2, Network, ShieldCheck, Fingerprint];
  return (
    <Section id="layers">
      <div className="grid lg:grid-cols-12 gap-12 items-start">
        <div className="lg:col-span-5 reveal lg:sticky lg:top-24">
          <Eyebrow>{c.hos.eyebrow}</Eyebrow>
          <h2 className="mt-4 text-display-3 text-foreground text-balance">
            {c.hos.title}
          </h2>
          <p className="mt-6 text-lg text-muted-foreground leading-relaxed text-pretty">{c.hos.sub}</p>
          <div className="mt-7 inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <Layers3 className="h-4 w-4 text-primary" aria-hidden="true" />
            <span className="text-[12.5px] text-foreground font-medium">{c.hos.note}</span>
          </div>
        </div>
        <div className="lg:col-span-7 reveal reveal-delay-1">
          <ol className="relative space-y-2" aria-label={c.hos.title}>
            {c.hos.layers.map((layer, i) => {
              const Icon = layerIcons[i] ?? Layers3;
              const isLive = layer.status === "live";
              return (
                <li key={layer.name}>
                  <article className="surface-card p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                          <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-[16px] font-semibold text-foreground">{layer.name}</h3>
                          <p className="mt-1 text-[13px] text-muted-foreground leading-relaxed text-pretty">
                            {layer.role}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.08em] flex-shrink-0 ${
                          isLive
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                            : "bg-muted text-muted-foreground border-dashed border-border"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${isLive ? "bg-emerald-500" : "bg-muted-foreground/60"}`}
                          aria-hidden="true"
                        />
                        {isLive ? c.hos.statusLive : c.hos.statusRoadmap}
                      </span>
                    </div>
                    <div className="mt-3 ms-12 flex flex-wrap gap-1.5">
                      {layer.tags.map((tag) => (
                        <span key={tag} className="text-[11px] text-muted-foreground bg-muted/60 border border-border rounded px-2 py-0.5 font-mono">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </article>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </Section>
  );
}

/* ============================================================ */
/* GlobalTrustLayer — six trust mechanisms shipped today         */
/* ============================================================ */

function GlobalTrustLayer({ c }: SP) {
  const icons = [Fingerprint, KeyRound, Activity, ShieldCheck, Network, Lock];
  return (
    <Section id="trust" className="bg-muted/30 border-y border-border">
      <OSLayerRibbon layer="trust" />
      <SectionHead eyebrow={c.trustLayer.eyebrow} title={c.trustLayer.title} sub={c.trustLayer.sub} />
      <div className="mt-14 grid md:grid-cols-2 lg:grid-cols-3 gap-3">
        {c.trustLayer.items.map((item, i) => {
          const Icon = icons[i] ?? ShieldCheck;
          const isLive = item.status === "live";
          return (
            <article
              key={item.t}
              className={`surface-card p-5 reveal ${i % 3 === 1 ? "reveal-delay-1" : i % 3 === 2 ? "reveal-delay-2" : ""}`}
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.08em] flex-shrink-0 ${
                    isLive
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                      : "bg-muted text-muted-foreground border-dashed border-border"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${isLive ? "bg-emerald-500" : "bg-muted-foreground/60"}`}
                    aria-hidden="true"
                  />
                  {isLive ? c.trustLayer.statusLive : c.trustLayer.statusRoadmap}
                </span>
              </div>
              <h3 className="font-display text-[15.5px] font-semibold text-foreground">{item.t}</h3>
              <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed text-pretty">{item.d}</p>
            </article>
          );
        })}
      </div>
      <p className="mt-10 text-center text-xs text-muted-foreground max-w-2xl mx-auto reveal">
        {c.trustLayer.note}
      </p>
    </Section>
  );
}

/* ============================================================ */
/* OSArchitectureMap — flagship operating-model visualization    */
/* ============================================================ */

function OSArchitectureMap({ c, isRtl }: SP & { isRtl: boolean }) {
  const m = c.osMap;
  return (
    <Section id="operating-model">
      <OSLayerRibbon layer="operating-model" />
      <SectionHead eyebrow={m.eyebrow} title={m.title} sub={m.sub} />

      <div className="mt-14 surface-card p-6 lg:p-10 reveal">
        {/* Top band — public service surfaces */}
        <div className="mb-8 lg:mb-10">
          <p className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-muted-foreground mb-3">
            {m.surfacesLabel}
          </p>
          <div className="flex flex-wrap gap-2">
            {m.surfaces.map((s) => (
              <span
                key={s}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[12px] font-medium text-emerald-700 dark:text-emerald-300"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                {s}
              </span>
            ))}
          </div>
        </div>

        {/* Three columns — beneficiary | trust core | institution */}
        <div className="relative grid lg:grid-cols-[1fr_auto_1fr] gap-4 lg:gap-6 items-stretch">
          {/* Connector line — desktop only, neutral horizontal so RTL-safe */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute inset-y-0 start-0 end-0 pointer-events-none"
          >
            <div className="absolute top-1/2 start-0 end-0 h-px bg-gradient-to-r from-primary/0 via-primary/40 to-primary/0" />
          </div>

          {/* Beneficiary lane */}
          <div className="relative surface-card border-primary/20 p-5 bg-card/80 backdrop-blur-sm">
            <div className="flex items-center gap-2 mb-4">
              <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Users className="h-4 w-4" aria-hidden="true" />
              </div>
              <h3 className="font-display text-[13px] font-semibold uppercase tracking-[0.12em] text-foreground">
                {m.beneficiary.title}
              </h3>
            </div>
            <ol className="space-y-2.5">
              {m.beneficiary.stages.map((stage, i) => (
                <li key={stage.t} className="flex items-start gap-3">
                  <span className="mt-0.5 h-5 w-5 rounded-md bg-muted text-foreground flex items-center justify-center text-[10.5px] font-mono font-semibold flex-shrink-0">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-display text-[13.5px] font-semibold text-foreground">{stage.t}</p>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0 text-[9.5px] font-medium uppercase tracking-[0.06em] ${
                          stage.live
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                            : "bg-muted text-muted-foreground border border-dashed border-border"
                        }`}
                      >
                        {stage.live ? c.trustLayer.statusLive : c.trustLayer.statusRoadmap}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-muted-foreground leading-relaxed">{stage.d}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-[10.5px] font-mono uppercase tracking-[0.12em] text-primary/80 inline-flex items-center gap-1.5">
              <ArrowRight className={`h-3 w-3 ${isRtl ? "rotate-180" : ""}`} aria-hidden="true" />
              {m.arrowL}
            </p>
          </div>

          {/* Trust core */}
          <div className="relative flex items-stretch lg:min-w-[280px]">
            <article className="relative w-full surface-card border-primary bg-primary/5 dark:bg-primary/10 p-5 text-center flex flex-col justify-center">
              <div className="mx-auto h-12 w-12 rounded-xl bg-primary text-primary-foreground flex items-center justify-center mb-3 shadow-sm">
                <Fingerprint className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="font-display text-[15px] font-semibold text-foreground">{m.core.title}</h3>
              <p className="mt-1 text-[11.5px] font-mono text-muted-foreground">{m.core.sub}</p>
              <ul className="mt-4 space-y-1.5 text-start">
                {m.core.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2 text-[12px] text-foreground/90">
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary mt-0.5 flex-shrink-0" aria-hidden="true" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </article>
          </div>

          {/* Institution lane */}
          <div className="relative surface-card border-primary/20 p-5 bg-card/80 backdrop-blur-sm">
            <div className="flex items-center gap-2 mb-4">
              <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Building2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <h3 className="font-display text-[13px] font-semibold uppercase tracking-[0.12em] text-foreground">
                {m.institution.title}
              </h3>
            </div>
            <ol className="space-y-2.5">
              {m.institution.stages.map((stage, i) => (
                <li key={stage.t} className="flex items-start gap-3">
                  <span className="mt-0.5 h-5 w-5 rounded-md bg-muted text-foreground flex items-center justify-center text-[10.5px] font-mono font-semibold flex-shrink-0">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-display text-[13.5px] font-semibold text-foreground">{stage.t}</p>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0 text-[9.5px] font-medium uppercase tracking-[0.06em] ${
                          stage.live
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                            : "bg-muted text-muted-foreground border border-dashed border-border"
                        }`}
                      >
                        {stage.live ? c.trustLayer.statusLive : c.trustLayer.statusRoadmap}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-muted-foreground leading-relaxed">{stage.d}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-[10.5px] font-mono uppercase tracking-[0.12em] text-primary/80 inline-flex items-center gap-1.5">
              <ArrowRight className={`h-3 w-3 ${isRtl ? "" : "rotate-180"}`} aria-hidden="true" />
              {m.arrowR}
            </p>
          </div>
        </div>

        {/* Bottom band — AI/automation overlay */}
        <div className="mt-8 lg:mt-10 pt-6 border-t border-border">
          <p className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-muted-foreground mb-3">
            {m.automationLabel}
          </p>
          <div className="flex flex-wrap gap-2">
            {m.automation.map((a) => {
              const isLive = a.includes("live") || a.includes("متاح");
              return (
                <span
                  key={a}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] font-medium ${
                    isLive
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-dashed border-border bg-muted/40 text-muted-foreground"
                  }`}
                >
                  <Cpu className="h-3 w-3" aria-hidden="true" />
                  {a}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <p className="mt-8 text-center text-xs text-muted-foreground max-w-3xl mx-auto reveal">
        {m.note}
      </p>
    </Section>
  );
}

/* ============================================================ */
/* HumanitarianSwift — trust-routing concept                     */
/* ============================================================ */

function SwiftZone({
  n,
  label,
  title,
  sub,
  size = "md",
}: {
  n: number;
  label: string;
  title: string;
  sub?: string;
  size?: "md" | "sm";
}) {
  const titleClass =
    size === "sm"
      ? "font-display text-[20px] md:text-[22px] font-semibold text-foreground text-balance"
      : "font-display text-[22px] md:text-[26px] font-semibold text-foreground text-balance";
  return (
    <div className="reveal">
      <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-muted-foreground/80">
        <span className="text-primary">§{String(n).padStart(2, "0")}</span> · {label}
      </p>
      <h3 className={`mt-2 ${titleClass}`}>{title}</h3>
      {sub ? (
        <p className="mt-2 text-[14px] text-muted-foreground max-w-3xl">{sub}</p>
      ) : null}
    </div>
  );
}

function specMetaList(spec: HomeContent["roles"]["spec"]) {
  return [
    { k: spec.labels.protocol, v: spec.protocolId, mono: true },
    { k: spec.labels.version, v: spec.version, mono: true },
    { k: spec.labels.status, v: spec.status },
    { k: spec.labels.layer, v: spec.layer, mono: true },
    { k: spec.labels.origin, v: spec.origin },
    { k: spec.labels.classification, v: spec.classification },
  ];
}

function statusChipClass(s: "live" | "phase2" | "future") {
  return s === "live"
    ? "border-primary/30 bg-primary/10 text-primary"
    : s === "phase2"
      ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
      : "border-border bg-muted/40 text-muted-foreground";
}

function statusDotClass(s: "live" | "phase2" | "future") {
  return s === "live" ? "bg-primary" : s === "phase2" ? "bg-amber-500" : "bg-muted-foreground/60";
}

const SPEC_GRID_BG: React.CSSProperties = {
  backgroundImage:
    "linear-gradient(to right, hsl(var(--border) / 0.45) 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--border) / 0.45) 1px, transparent 1px)",
  backgroundSize: "32px 32px",
};

function SpecSheetHeader({ spec }: { spec: HomeContent["roles"]["spec"] }) {
  return (
    <div className="reveal rounded-xl border border-border bg-background/80 backdrop-blur-sm p-4 md:p-5 mb-10">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
        <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-muted-foreground">
          <span className="text-primary">●</span> {spec.protocolId} ·{" "}
          <span className="text-foreground">{spec.version}</span> · {spec.status}
        </p>
        <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-muted-foreground/70">
          {spec.layer}
        </p>
      </div>
      <dl className="mt-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-3">
        {specMetaList(spec).map((m) => (
          <div key={m.k}>
            <dt className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-muted-foreground/70">
              {m.k}
            </dt>
            <dd className={`mt-0.5 text-[12px] text-foreground ${m.mono ? "font-mono" : ""}`}>
              {m.v}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function SpecFooter({ data }: { data: { version: string; governance: string; contact: string } }) {
  return (
    <div className="reveal mt-14 rounded-xl border border-dashed border-border bg-background/60 backdrop-blur-sm p-5 md:p-6">
      <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-muted-foreground/80">
        <span className="text-primary">●</span> {data.version}
      </p>
      <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground max-w-3xl">
        {data.governance}
      </p>
      <p className="mt-2 text-[12.5px] text-muted-foreground/80 font-mono">{data.contact}</p>
    </div>
  );
}

function MultiRoleArchitecture({ c }: SP) {
  const sec = c.roles.spec.labels.sectionLabel;
  const m = c.roles.matrix;
  const { isRtl } = useLanguage();
  return (
    <Section
      id="roles"
      className="bg-muted/40 border-y-2 border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 opacity-[0.35] pointer-events-none" style={SPEC_GRID_BG} aria-hidden="true" />
      <div className="relative">
        <SpecSheetHeader spec={c.roles.spec} />
        <SectionHead eyebrow={c.roles.eyebrow} title={c.roles.title} sub={c.roles.sub} />

        {/* §01 Framework */}
        <div className="mt-14">
          <SwiftZone n={1} label={sec} title={c.roles.framework.title} sub={c.roles.framework.sub} />
        </div>

        {/* §02 Role matrix */}
        <div className="mt-14">
          <SwiftZone n={2} label={sec} title={m.title} sub={m.sub} />
        </div>
        <div className="mt-5 reveal rounded-xl border border-border bg-background overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left">
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{m.headers.code}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{m.headers.role}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{m.headers.sees}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{m.headers.controls}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{m.headers.entry}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{m.headers.status}</th>
                </tr>
              </thead>
              <tbody>
                {m.rows.map((r) => (
                  <tr key={r.code} className="border-b border-border/60 last:border-b-0 align-top">
                    <td className="px-3 py-3 font-mono text-[12px] text-primary whitespace-nowrap" dir="ltr">{r.code}</td>
                    <td className="px-3 py-3 font-medium text-foreground whitespace-nowrap">{r.role}</td>
                    <td className="px-3 py-3 text-muted-foreground">{r.sees}</td>
                    <td className="px-3 py-3 text-muted-foreground">{r.controls}</td>
                    <td className="px-3 py-3 font-mono text-[11.5px] text-muted-foreground" dir={r.entry.startsWith("/") ? "ltr" : undefined}>{r.entry}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-[0.12em] ${statusChipClass(r.status)}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(r.status)}`} aria-hidden="true" />
                        {r.status === "live" ? m.liveLabel : m.phase2Label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* §03 Separation of duties */}
        <div className="mt-16">
          <SwiftZone n={3} label={sec} title={c.roles.separation.title} sub={c.roles.separation.sub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-3 reveal">
          {c.roles.separation.principles.map((p, i) => (
            <div key={p.t} className="rounded-xl border border-border bg-background p-4">
              <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-muted-foreground/70">
                <span className="text-primary">{String(i + 1).padStart(2, "0")}</span>
              </p>
              <h4 className="mt-1.5 font-display text-[15.5px] font-semibold text-foreground">{p.t}</h4>
              <p className="mt-1.5 text-[13px] text-muted-foreground leading-relaxed">{p.d}</p>
            </div>
          ))}
        </div>

        {/* §04 Entry points */}
        <div className="mt-16">
          <SwiftZone n={4} label={sec} title={c.roles.entryPoints.title} sub={c.roles.entryPoints.sub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-3 reveal">
          {c.roles.entryPoints.lanes.map((l) => (
            <div key={l.actor} className="rounded-xl border border-border bg-background p-4 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-display text-[15.5px] font-semibold text-foreground">{l.actor}</h4>
                <span className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.12em] ${statusChipClass(l.status)}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(l.status)}`} aria-hidden="true" />
                  {l.status === "live" ? m.liveLabel : m.phase2Label}
                </span>
              </div>
              <p className="font-mono text-[11.5px] text-primary" dir={l.path.startsWith("/") ? "ltr" : undefined}>{l.path}</p>
              <p className="text-[13px] text-muted-foreground leading-relaxed">{l.desc}</p>
            </div>
          ))}
        </div>
        <p className={`mt-4 text-[12.5px] text-muted-foreground/80 max-w-3xl ${isRtl ? "text-right" : "text-left"}`}>
          {c.roles.entryPoints.footnote}
        </p>

        <SpecFooter data={c.roles.specFooter} />
      </div>
    </Section>
  );
}

function ServiceAccessGateway({ c }: SP) {
  const sec = c.gateway.spec.labels.sectionLabel;
  const d = c.gateway.domains;
  return (
    <Section
      id="access-gateway"
      className="bg-background border-y-2 border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 opacity-[0.25] pointer-events-none" style={SPEC_GRID_BG} aria-hidden="true" />
      <div className="relative">
        <SpecSheetHeader spec={c.gateway.spec} />
        <SectionHead eyebrow={c.gateway.eyebrow} title={c.gateway.title} sub={c.gateway.sub} />

        {/* §01 Framework */}
        <div className="mt-14">
          <SwiftZone n={1} label={sec} title={c.gateway.framework.title} sub={c.gateway.framework.sub} />
        </div>

        {/* §02 Service domains */}
        <div className="mt-14">
          <SwiftZone n={2} label={sec} title={d.title} sub={d.sub} />
        </div>
        <div className="mt-5 reveal rounded-xl border border-border bg-background overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left">
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{d.headers.domain}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{d.headers.owner}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{d.headers.scope}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{d.headers.status}</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.domain} className="border-b border-border/60 last:border-b-0 align-top">
                    <td className="px-3 py-3 font-medium text-foreground whitespace-nowrap">{r.domain}</td>
                    <td className="px-3 py-3 text-muted-foreground">{r.owner}</td>
                    <td className="px-3 py-3 font-mono text-[11.5px] text-muted-foreground" dir="ltr">{r.scope}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-[0.12em] ${statusChipClass(r.status)}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(r.status)}`} aria-hidden="true" />
                        {r.status === "live" ? d.liveLabel : r.status === "phase2" ? d.phase2Label : d.futureLabel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* §03 Access flow */}
        <div className="mt-16">
          <SwiftZone n={3} label={sec} title={c.gateway.flow.title} sub={c.gateway.flow.sub} />
        </div>
        <ol className="mt-5 grid md:grid-cols-5 gap-3 reveal">
          {c.gateway.flow.steps.map((s, i) => (
            <li key={s.t} className="rounded-xl border border-border bg-background p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] tracking-[0.16em] uppercase text-primary">
                  STEP {String(i + 1).padStart(2, "0")}
                </span>
                <span className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9.5px] font-mono uppercase tracking-[0.12em] ${statusChipClass(s.status)}`}>
                  <span className={`h-1 w-1 rounded-full ${statusDotClass(s.status)}`} aria-hidden="true" />
                  {s.status === "live" ? d.liveLabel : d.phase2Label}
                </span>
              </div>
              <h4 className="font-display text-[14.5px] font-semibold text-foreground">{s.t}</h4>
              <p className="text-[12.5px] text-muted-foreground leading-relaxed">{s.d}</p>
            </li>
          ))}
        </ol>

        {/* §04 Principles */}
        <div className="mt-16">
          <SwiftZone n={4} label={sec} title={c.gateway.principles.title} sub={c.gateway.principles.sub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-3 reveal">
          {c.gateway.principles.items.map((p, i) => (
            <div key={p.t} className="rounded-xl border border-border bg-background p-4 border-l-2 border-l-primary/40">
              <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-muted-foreground/70">
                <span className="text-primary">{String(i + 1).padStart(2, "0")}</span>
              </p>
              <h4 className="mt-1.5 font-display text-[15.5px] font-semibold text-foreground">{p.t}</h4>
              <p className="mt-1.5 text-[13px] text-muted-foreground leading-relaxed">{p.d}</p>
            </div>
          ))}
        </div>

        <SpecFooter data={c.gateway.specFooter} />
      </div>
    </Section>
  );
}

function InfraStack({ c }: SP) {
  const sec = c.infra.spec.labels.sectionLabel;
  const s = c.infra.stack;
  return (
    <Section
      id="infrastructure"
      className="bg-background border-y-2 border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 opacity-[0.25] pointer-events-none" style={SPEC_GRID_BG} aria-hidden="true" />
      <div className="relative">
        <SpecSheetHeader spec={c.infra.spec} />
        <SectionHead eyebrow={c.infra.eyebrow} title={c.infra.title} sub={c.infra.sub} />

        {/* §01 Framework */}
        <div className="mt-14">
          <SwiftZone n={1} label={sec} title={c.infra.framework.title} sub={c.infra.framework.sub} />
        </div>

        {/* §02 Stack matrix */}
        <div className="mt-14">
          <SwiftZone n={2} label={sec} title={s.title} sub={s.sub} />
        </div>
        <div className="mt-5 reveal rounded-xl border border-border bg-background overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left">
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{s.headers.layer}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{s.headers.tech}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{s.headers.role}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{s.headers.status}</th>
                </tr>
              </thead>
              <tbody>
                {s.rows.map((r) => (
                  <tr key={r.layer} className="border-b border-border/60 last:border-b-0 align-top">
                    <td className="px-3 py-3 font-medium text-foreground whitespace-nowrap">{r.layer}</td>
                    <td className="px-3 py-3 font-mono text-[11.5px] text-primary" dir="ltr">{r.tech}</td>
                    <td className="px-3 py-3 text-muted-foreground">{r.role}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-[0.12em] ${statusChipClass(r.status)}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(r.status)}`} aria-hidden="true" />
                        {r.status === "live" ? s.liveLabel : r.status === "phase2" ? s.phase2Label : s.futureLabel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* §03 Deployment */}
        <div className="mt-16">
          <SwiftZone n={3} label={sec} title={c.infra.deployment.title} sub={c.infra.deployment.sub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-3 reveal">
          {c.infra.deployment.principles.map((p, i) => (
            <div key={p.t} className="rounded-xl border border-border bg-background p-4">
              <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-muted-foreground/70">
                <span className="text-primary">{String(i + 1).padStart(2, "0")}</span>
              </p>
              <h4 className="mt-1.5 font-display text-[15.5px] font-semibold text-foreground">{p.t}</h4>
              <p className="mt-1.5 text-[13px] text-muted-foreground leading-relaxed">{p.d}</p>
            </div>
          ))}
        </div>

        {/* §04 Resilience */}
        <div className="mt-16">
          <SwiftZone n={4} label={sec} title={c.infra.resilience.title} sub={c.infra.resilience.sub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-3 reveal">
          {c.infra.resilience.principles.map((p, i) => (
            <div key={p.t} className="rounded-xl border border-border bg-background p-4 border-l-2 border-l-primary/40">
              <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-muted-foreground/70">
                <span className="text-primary">{String(i + 1).padStart(2, "0")}</span>
              </p>
              <h4 className="mt-1.5 font-display text-[15.5px] font-semibold text-foreground">{p.t}</h4>
              <p className="mt-1.5 text-[13px] text-muted-foreground leading-relaxed">{p.d}</p>
            </div>
          ))}
        </div>

        <SpecFooter data={c.infra.specFooter} />
      </div>
    </Section>
  );
}

function GovernanceLedger({ c }: SP) {
  const sec = c.governance.spec.labels.sectionLabel;
  const ctrl = c.governance.controls;
  const diff = c.governance.differentiation;
  return (
    <Section
      id="governance"
      className="bg-muted/40 border-y-2 border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 opacity-[0.35] pointer-events-none" style={SPEC_GRID_BG} aria-hidden="true" />
      <div className="relative">
        <SpecSheetHeader spec={c.governance.spec} />
        <SectionHead eyebrow={c.governance.eyebrow} title={c.governance.title} sub={c.governance.sub} />

        {/* §01 Framework */}
        <div className="mt-14">
          <SwiftZone n={1} label={sec} title={c.governance.framework.title} sub={c.governance.framework.sub} />
        </div>

        {/* §02 Controls matrix */}
        <div className="mt-14">
          <SwiftZone n={2} label={sec} title={ctrl.title} sub={ctrl.sub} />
        </div>
        <div className="mt-5 reveal rounded-xl border border-border bg-background overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left">
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{ctrl.headers.control}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{ctrl.headers.what}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{ctrl.headers.verifies}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{ctrl.headers.status}</th>
                </tr>
              </thead>
              <tbody>
                {ctrl.rows.map((r) => (
                  <tr key={r.control} className="border-b border-border/60 last:border-b-0 align-top">
                    <td className="px-3 py-3 font-medium text-foreground whitespace-nowrap">{r.control}</td>
                    <td className="px-3 py-3 text-muted-foreground">{r.what}</td>
                    <td className="px-3 py-3 text-muted-foreground">{r.verifies}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-[0.12em] ${statusChipClass(r.status)}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(r.status)}`} aria-hidden="true" />
                        {r.status === "live" ? ctrl.liveLabel : r.status === "phase2" ? ctrl.phase2Label : ctrl.futureLabel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* §03 Funder confidence */}
        <div className="mt-16">
          <SwiftZone n={3} label={sec} title={c.governance.funder.title} sub={c.governance.funder.sub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-3 reveal">
          {c.governance.funder.items.map((p, i) => (
            <div key={p.t} className="rounded-xl border border-border bg-background p-4 border-l-2 border-l-primary/40">
              <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-muted-foreground/70">
                <span className="text-primary">{String(i + 1).padStart(2, "0")}</span>
              </p>
              <h4 className="mt-1.5 font-display text-[15.5px] font-semibold text-foreground">{p.t}</h4>
              <p className="mt-1.5 text-[13px] text-muted-foreground leading-relaxed">{p.d}</p>
            </div>
          ))}
        </div>

        {/* §04 Differentiation */}
        <div className="mt-16">
          <SwiftZone n={4} label={sec} title={diff.title} sub={diff.sub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 gap-4 reveal">
          <div className="rounded-xl border border-dashed border-border bg-background/60 p-5">
            <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-muted-foreground/80 mb-3">
              <span className="text-muted-foreground">●</span> {diff.notLabel}
            </p>
            <ul className="space-y-2">
              {diff.notList.map((t) => (
                <li key={t} className="text-[13.5px] text-muted-foreground leading-relaxed flex gap-2">
                  <span className="text-muted-foreground/60 font-mono shrink-0" aria-hidden="true">—</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-5">
            <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-primary mb-3">
              <span>●</span> {diff.isLabel}
            </p>
            <ul className="space-y-2">
              {diff.isList.map((t) => (
                <li key={t} className="text-[13.5px] text-foreground leading-relaxed flex gap-2">
                  <span className="text-primary font-mono shrink-0" aria-hidden="true">+</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <SpecFooter data={c.governance.specFooter} />
      </div>
    </Section>
  );
}

function SysArch({ c }: SP) {
  const t = c.sysArch;
  const sec = t.spec.labels.sectionLabel;
  const layerStatusClass = (k: "live" | "mvp" | "roadmap") =>
    k === "live"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      : k === "mvp"
      ? "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-400"
      : "border-border bg-muted/40 text-muted-foreground";
  const dataStatusClass = layerStatusClass;
  const stackStateClass = (k: "live" | "mvp" | "roadmap" | "refused") =>
    k === "live"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      : k === "mvp"
      ? "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-400"
      : k === "roadmap"
      ? "border-border bg-muted/40 text-muted-foreground"
      : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-400";
  return (
    <Section
      id="sys-arch"
      className="bg-muted/30 border-y-2 border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 opacity-[0.35] pointer-events-none" style={SPEC_GRID_BG} aria-hidden="true" />
      <div className="relative">
        <SpecSheetHeader spec={t.spec} />
        <SectionHead eyebrow={t.eyebrow} title={t.title} sub={t.sub} />

        {/* §01 OS layer composition */}
        <div className="mt-14">
          <SwiftZone n={1} label={sec} title={t.layersTitle} sub={t.layersSub} />
        </div>
        <div className="mt-5 reveal rounded-xl border border-border bg-background overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left">
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.layersHeaders.layer}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.layersHeaders.composition}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.layersHeaders.status}</th>
                </tr>
              </thead>
              <tbody>
                {t.layers.map((row) => (
                  <tr key={row.layer} className="border-b border-border/60 last:border-b-0 align-top">
                    <td className="px-3 py-3 font-mono text-[11.5px] text-primary whitespace-nowrap">{row.layer}</td>
                    <td className="px-3 py-3 text-muted-foreground">{row.composition}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10.5px] font-mono uppercase tracking-[0.12em] ${layerStatusClass(row.status)}`}>
                        {t.layersStatus[row.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* §02 Data lifecycle */}
        <div className="mt-16">
          <SwiftZone n={2} label={sec} title={t.dataTitle} sub={t.dataSub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-4 reveal">
          {t.dataStages.map((s) => (
            <div key={s.n} className="rounded-xl border border-border bg-background p-5 flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[11px] tracking-[0.18em] uppercase text-primary">{s.n}</span>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-[0.12em] ${dataStatusClass(s.s)}`}>
                  {t.layersStatus[s.s]}
                </span>
              </div>
              <h4 className="text-[15.5px] font-semibold text-foreground">{s.t}</h4>
              <p className="text-[13px] text-muted-foreground leading-relaxed">{s.d}</p>
            </div>
          ))}
        </div>

        {/* §03 Tech stack */}
        <div className="mt-16">
          <SwiftZone n={3} label={sec} title={t.stackTitle} sub={t.stackSub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 gap-4 reveal">
          {t.stackGroups.map((g) => (
            <div key={g.group} className="rounded-xl border border-border bg-background p-5">
              <p className="font-mono text-[10.5px] tracking-[0.16em] uppercase text-primary mb-3">{g.group}</p>
              <ul className="space-y-3">
                {g.items.map((it) => (
                  <li key={it.name} className="flex items-start justify-between gap-3 border-b border-border/40 last:border-b-0 pb-3 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-medium text-foreground">{it.name}</p>
                      <p className="text-[12px] text-muted-foreground leading-relaxed mt-0.5">{it.note}</p>
                    </div>
                    <span className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-[0.12em] ${stackStateClass(it.state)}`}>
                      {t.stackChip[it.state]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* §04 Implementation priorities */}
        <div className="mt-16">
          <SwiftZone n={4} label={sec} title={t.prioritiesTitle} sub={t.prioritiesSub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-4 reveal">
          {t.priorities.map((p) => (
            <div key={p.n} className="rounded-xl border border-border bg-background p-5 flex flex-col gap-2">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-[11px] tracking-[0.18em] uppercase text-primary">{p.n}</span>
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-muted-foreground/70">{sec}</span>
              </div>
              <h4 className="text-[15.5px] font-semibold text-foreground">{p.t}</h4>
              <p className="text-[13px] text-muted-foreground leading-relaxed">{p.d}</p>
            </div>
          ))}
        </div>

        {/* §05 Data trust posture */}
        <div className="mt-16">
          <SwiftZone n={5} label={sec} title={t.ethicsTitle} sub={t.ethicsSub} />
        </div>
        <div className="mt-5 reveal rounded-xl border border-primary/30 bg-primary/5 p-5">
          <ul className="space-y-2.5">
            {t.ethics.map((e) => (
              <li key={e} className="text-[13.5px] text-foreground leading-relaxed flex gap-2">
                <span className="text-primary font-mono shrink-0" aria-hidden="true">+</span>
                <span>{e}</span>
              </li>
            ))}
          </ul>
        </div>

        <SpecFooter data={t.specFooter} />
      </div>
    </Section>
  );
}

function ExecReady({ c }: SP) {
  const t = c.execReady;
  const sec = t.spec.labels.sectionLabel;
  const classChipClass = (k: "core" | "pilot" | "future") =>
    k === "core"
      ? "border-primary/40 bg-primary/10 text-primary"
      : k === "pilot"
      ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
      : "border-border bg-muted/40 text-muted-foreground";
  const matChipClass = (k: "concept" | "mvp" | "pilot" | "scaled") =>
    k === "concept"
      ? "border-border bg-background text-muted-foreground"
      : k === "mvp"
      ? "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-400"
      : k === "pilot"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      : "border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-400";
  return (
    <Section
      id="exec-ready"
      className="bg-background border-y-2 border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 opacity-[0.35] pointer-events-none" style={SPEC_GRID_BG} aria-hidden="true" />
      <div className="relative">
        <SpecSheetHeader spec={t.spec} />
        <SectionHead eyebrow={t.eyebrow} title={t.title} sub={t.sub} />

        {/* §01 Framework */}
        <div className="mt-14">
          <SwiftZone n={1} label={sec} title={t.framework.title} sub={t.framework.sub} />
        </div>

        {/* §02 Capability maturity matrix */}
        <div className="mt-14">
          <SwiftZone n={2} label={sec} title={t.matrixTitle} sub={t.matrixSub} />
        </div>
        <div className="mt-5 reveal rounded-xl border border-border bg-background overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left">
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.matrixHeaders.capability}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.matrixHeaders.classification}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.matrixHeaders.maturity}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.matrixHeaders.pilotFit}</th>
                </tr>
              </thead>
              <tbody>
                {t.matrixRows.map((row) => (
                  <tr key={row.cap} className="border-b border-border/60 last:border-b-0 align-top">
                    <td className="px-3 py-3 text-foreground">{row.cap}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10.5px] font-mono uppercase tracking-[0.12em] ${classChipClass(row.cls)}`}>
                        {t.classChip[row.cls]}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10.5px] font-mono uppercase tracking-[0.12em] ${matChipClass(row.mat)}`}>
                        {t.maturityChip[row.mat]}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-[11.5px] text-muted-foreground whitespace-nowrap">{row.fit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* §03 Implementation progression */}
        <div className="mt-16">
          <SwiftZone n={3} label={sec} title={t.progressionTitle} sub={t.progressionSub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-4 gap-4 reveal">
          {t.progressionStages.map((s) => (
            <div key={s.n} className="rounded-xl border border-border bg-background p-5 flex flex-col gap-3">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-[11px] tracking-[0.18em] uppercase text-primary">{s.n}</span>
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-muted-foreground/70">{sec}</span>
              </div>
              <h4 className="text-[16px] font-semibold text-foreground">{s.t}</h4>
              <p className="text-[13px] text-muted-foreground leading-relaxed">{s.d}</p>
              <p className="text-[12px] text-foreground/80 italic mt-auto pt-2 border-t border-border/60">{s.state}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 reveal rounded-xl border border-dashed border-border bg-muted/20 p-5">
          <ul className="space-y-2">
            {t.progressionRefusals.map((r) => (
              <li key={r} className="text-[13px] text-muted-foreground leading-relaxed flex gap-2">
                <span className="text-muted-foreground/60 font-mono shrink-0" aria-hidden="true">—</span>
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* §04 Stakeholder lenses */}
        <div className="mt-16">
          <SwiftZone n={4} label={sec} title={t.lensesTitle} sub={t.lensesSub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-4 reveal">
          {t.lenses.map((lens) => (
            <div key={lens.role} className="rounded-xl border border-border bg-background p-5 flex flex-col gap-3">
              <p className="font-mono text-[10.5px] tracking-[0.16em] uppercase text-primary">{lens.role}</p>
              <p className="text-[13.5px] text-foreground leading-relaxed italic">{lens.question}</p>
              <ol className="space-y-1.5 mt-1">
                {lens.path.map((step, i) => (
                  <li key={step.label} className="text-[12.5px] leading-relaxed flex gap-2">
                    <span className="font-mono text-muted-foreground/70 shrink-0">{String(i + 1).padStart(2, "0")}</span>
                    <a
                      href={step.anchor}
                      className="text-primary hover:underline underline-offset-2 decoration-primary/40"
                    >
                      {step.label}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>

        <SpecFooter data={t.specFooter} />
      </div>
    </Section>
  );
}

function PilotValue({ c }: SP) {
  const t = c.pilotValue;
  const sec = t.spec.labels.sectionLabel;
  const grpClass = (k: "foundation" | "pilot" | "expansion") =>
    k === "foundation"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      : k === "pilot"
      ? "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-400"
      : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400";
  return (
    <Section
      id="pilot-value"
      className="bg-background border-y-2 border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 opacity-[0.35] pointer-events-none" style={SPEC_GRID_BG} aria-hidden="true" />
      <div className="relative">
        <SpecSheetHeader spec={t.spec} />
        <SectionHead eyebrow={t.eyebrow} title={t.title} sub={t.sub} />

        {/* §01 Pilot value per role */}
        <div className="mt-14">
          <SwiftZone n={1} label={sec} title={t.valueTitle} sub={t.valueSub} />
        </div>
        <div className="mt-5 reveal rounded-xl border border-border bg-muted/20 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left">
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.valueHeaders.role}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.valueHeaders.proves}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.valueHeaders.evidence}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground whitespace-nowrap">{t.valueHeaders.packages}</th>
                </tr>
              </thead>
              <tbody>
                {t.valueRows.map((row) => (
                  <tr key={row.role} className="border-b border-border/60 last:border-b-0 align-top">
                    <td className="px-3 py-3 font-medium text-foreground whitespace-nowrap">{row.role}</td>
                    <td className="px-3 py-3 text-foreground/85">{row.proves}</td>
                    <td className="px-3 py-3 text-muted-foreground italic">{row.evidence}</td>
                    <td className="px-3 py-3 font-mono text-[11.5px] text-primary whitespace-nowrap">{row.packages}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* §02 Capability rollout grouping */}
        <div className="mt-16">
          <SwiftZone n={2} label={sec} title={t.groupsTitle} sub={t.groupsSub} />
        </div>
        <div className="mt-5 grid md:grid-cols-3 gap-4 reveal">
          {t.groups.map((g) => (
            <div key={g.n} className="rounded-xl border border-border bg-muted/20 p-5 flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-primary">{g.n}</p>
                <span className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-[0.12em] ${grpClass(g.key)}`}>
                  {t.groupChip[g.key]}
                </span>
              </div>
              <h4 className="text-[15px] font-semibold text-foreground leading-snug">{g.label}</h4>
              <p className="text-[12.5px] text-muted-foreground leading-relaxed italic">{g.intent}</p>
              <ul className="space-y-1.5 mt-1 border-t border-border/60 pt-3">
                {g.items.map((i) => (
                  <li key={i} className="text-[12.5px] text-foreground leading-relaxed flex gap-2">
                    <span className="text-primary font-mono shrink-0" aria-hidden="true">·</span>
                    <span>{i}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* §03 Real-world trust & risk posture */}
        <div className="mt-16">
          <SwiftZone n={3} label={sec} title={t.trustTitle} sub={t.trustSub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 gap-3.5 reveal">
          {t.trustItems.map((it, i) => (
            <div key={it.t} className="rounded-xl border border-border bg-muted/20 p-4 flex gap-3">
              <span className="font-mono text-[11px] text-primary shrink-0 pt-0.5">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <p className="text-[13.5px] font-medium text-foreground leading-snug">{it.t}</p>
                <p className="text-[12.5px] text-muted-foreground leading-relaxed mt-1">{it.d}</p>
              </div>
            </div>
          ))}
        </div>

        <SpecFooter data={t.specFooter} />
      </div>
    </Section>
  );
}

function Rollout({ c }: SP) {
  const t = c.rollout;
  const sec = t.spec.labels.sectionLabel;
  const pkgKeyClass = (k: "reviewable" | "scoped" | "multiparty" | "sponsor") =>
    k === "reviewable"
      ? "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-400"
      : k === "scoped"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      : k === "multiparty"
      ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
      : "border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-400";
  return (
    <Section
      id="rollout"
      className="bg-muted/30 border-y-2 border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 opacity-[0.35] pointer-events-none" style={SPEC_GRID_BG} aria-hidden="true" />
      <div className="relative">
        <SpecSheetHeader spec={t.spec} />
        <SectionHead eyebrow={t.eyebrow} title={t.title} sub={t.sub} />

        {/* §01 Rollout maturity ladder */}
        <div className="mt-14">
          <SwiftZone n={1} label={sec} title={t.ladderTitle} sub={t.ladderSub} />
        </div>
        <div className="mt-5 reveal rounded-xl border border-border bg-background overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left">
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.ladderHeaders.stage}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.ladderHeaders.name}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.ladderHeaders.truth}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.ladderHeaders.gate}</th>
                </tr>
              </thead>
              <tbody>
                {t.ladder.map((row) => (
                  <tr key={row.n} className="border-b border-border/60 last:border-b-0 align-top">
                    <td className="px-3 py-3 font-mono text-[11.5px] text-primary whitespace-nowrap">{row.n}</td>
                    <td className="px-3 py-3 font-medium text-foreground whitespace-nowrap">{row.name}</td>
                    <td className="px-3 py-3 text-muted-foreground">{row.truth}</td>
                    <td className="px-3 py-3 text-muted-foreground/80 italic">{row.gate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* §02 Execution packages */}
        <div className="mt-16">
          <SwiftZone n={2} label={sec} title={t.packagesTitle} sub={t.packagesSub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 gap-4 reveal">
          {t.packages.map((p) => (
            <div key={p.n} className="rounded-xl border border-border bg-background p-5 flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-primary">{p.n}</p>
                  <h4 className="text-[16px] font-semibold text-foreground mt-0.5">{p.name}</h4>
                </div>
                <span className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-[0.12em] ${pkgKeyClass(p.key)}`}>
                  {t.pkgChip[p.key]}
                </span>
              </div>
              <p className="font-mono text-[11px] text-muted-foreground tracking-wide">{p.tier}</p>
              <p className="text-[12.5px] text-foreground/80 italic">{p.for}</p>
              <div className="border-t border-border/60 pt-3">
                <ul className="space-y-1.5">
                  {p.includes.map((i) => (
                    <li key={i} className="text-[12.5px] text-foreground leading-relaxed flex gap-2">
                      <span className="text-primary font-mono shrink-0" aria-hidden="true">+</span>
                      <span>{i}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="border-t border-dashed border-border/60 pt-3">
                <ul className="space-y-1.5">
                  {p.excludes.map((i) => (
                    <li key={i} className="text-[12.5px] text-muted-foreground leading-relaxed flex gap-2">
                      <span className="text-muted-foreground/60 font-mono shrink-0" aria-hidden="true">—</span>
                      <span>{i}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>

        {/* §03 Production gate */}
        <div className="mt-16">
          <SwiftZone n={3} label={sec} title={t.productionTitle} sub={t.productionSub} />
        </div>
        <div className="mt-5 reveal rounded-xl border border-primary/30 bg-primary/5 p-5">
          <ul className="space-y-2.5">
            {t.production.map((p, i) => (
              <li key={p} className="text-[13.5px] text-foreground leading-relaxed flex gap-3">
                <span className="font-mono text-primary shrink-0">{String(i + 1).padStart(2, "0")}</span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* §04 Strategic tracks */}
        <div className="mt-16">
          <SwiftZone n={4} label={sec} title={t.tracksTitle} sub={t.tracksSub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-4 reveal">
          {t.tracks.map((tr) => (
            <div key={tr.role} className="rounded-xl border border-border bg-background p-5 flex flex-col gap-2.5">
              <p className="font-mono text-[10.5px] tracking-[0.16em] uppercase text-primary">{tr.role}</p>
              <p className="text-[13px] text-foreground leading-relaxed">
                <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-primary/80 me-1.5">›</span>
                {tr.next}
              </p>
              <p className="text-[12.5px] text-muted-foreground/80 leading-relaxed italic">
                <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-muted-foreground/60 me-1.5">×</span>
                {tr.wrong}
              </p>
              <div className="mt-auto pt-2 border-t border-border/60">
                <a href={`mailto:${tr.contact}`} className="text-[12px] font-mono text-primary hover:underline underline-offset-2 break-all">
                  {tr.contact}
                </a>
              </div>
            </div>
          ))}
        </div>

        <SpecFooter data={t.specFooter} />
      </div>
    </Section>
  );
}

function PilotBrief({ c }: SP) {
  const sec = c.pilotBrief.spec.labels.sectionLabel;
  const t = c.pilotBrief;
  return (
    <Section
      id="pilot"
      className="bg-muted/40 border-y-2 border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 opacity-[0.35] pointer-events-none" style={SPEC_GRID_BG} aria-hidden="true" />
      <div className="relative">
        <SpecSheetHeader spec={t.spec} />
        <SectionHead eyebrow={t.eyebrow} title={t.title} sub={t.sub} />

        {/* §01 Framework: IS / IS NOT */}
        <div className="mt-14">
          <SwiftZone n={1} label={sec} title={t.framework.title} sub={t.framework.sub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 gap-4 reveal">
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-5">
            <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-primary mb-3">
              <span>●</span> {t.isLabel}
            </p>
            <ul className="space-y-2">
              {t.isList.map((s) => (
                <li key={s} className="text-[13.5px] text-foreground leading-relaxed flex gap-2">
                  <span className="text-primary font-mono shrink-0" aria-hidden="true">+</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-dashed border-border bg-background/60 p-5">
            <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-muted-foreground/80 mb-3">
              <span className="text-muted-foreground">●</span> {t.notLabel}
            </p>
            <ul className="space-y-2">
              {t.notList.map((s) => (
                <li key={s} className="text-[13.5px] text-muted-foreground leading-relaxed flex gap-2">
                  <span className="text-muted-foreground/60 font-mono shrink-0" aria-hidden="true">—</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* §02 Pilot tiers table */}
        <div className="mt-16">
          <SwiftZone n={2} label={sec} title={t.tiersTitle} sub={t.tiersSub} />
        </div>
        <div className="mt-5 reveal rounded-xl border border-border bg-background overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left">
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.tiersHeaders.tier}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.tiersHeaders.name}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.tiersHeaders.duration}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.tiersHeaders.what}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{t.tiersHeaders.what_not}</th>
                </tr>
              </thead>
              <tbody>
                {t.tiers.map((row) => (
                  <tr key={row.tier} className="border-b border-border/60 last:border-b-0 align-top">
                    <td className="px-3 py-3 font-mono text-[11.5px] text-primary whitespace-nowrap">{row.tier}</td>
                    <td className="px-3 py-3 font-medium text-foreground whitespace-nowrap">{row.name}</td>
                    <td className="px-3 py-3 font-mono text-[11px] text-muted-foreground whitespace-nowrap">{row.duration}</td>
                    <td className="px-3 py-3 text-muted-foreground">{row.what}</td>
                    <td className="px-3 py-3 text-muted-foreground/80 italic">{row.what_not}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* §03 Mutual obligations */}
        <div className="mt-16">
          <SwiftZone n={3} label={sec} title={t.mutualTitle} sub={t.mutualSub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 gap-4 reveal">
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-5">
            <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-primary mb-3">● {t.weBringLabel}</p>
            <ul className="space-y-2">
              {t.weBring.map((s) => (
                <li key={s} className="text-[13.5px] text-foreground leading-relaxed flex gap-2">
                  <span className="text-primary font-mono shrink-0" aria-hidden="true">+</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-border bg-background p-5">
            <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-foreground/80 mb-3">● {t.weAskLabel}</p>
            <ul className="space-y-2">
              {t.weAsk.map((s) => (
                <li key={s} className="text-[13.5px] text-muted-foreground leading-relaxed flex gap-2">
                  <span className="text-foreground/60 font-mono shrink-0" aria-hidden="true">›</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* §04 Decision-maker checklist */}
        <div className="mt-16">
          <SwiftZone n={4} label={sec} title={t.decisionTitle} sub={t.decisionSub} />
        </div>
        <ol className="mt-5 grid md:grid-cols-2 gap-3 reveal">
          {t.decisionItems.map((item, i) => (
            <li key={item} className="rounded-xl border border-border bg-background p-4 flex gap-3 items-start">
              <span className="font-mono text-[11px] tracking-[0.14em] uppercase text-primary shrink-0 mt-0.5">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="text-[13.5px] text-foreground leading-relaxed">{item}</span>
            </li>
          ))}
        </ol>

        {/* §05 Next steps */}
        <div className="mt-16">
          <SwiftZone n={5} label={sec} title={t.nextStepsTitle} sub={t.nextStepsSub} />
        </div>
        <ol className="mt-5 grid md:grid-cols-5 gap-3 reveal">
          {t.nextSteps.map((s) => (
            <li key={s.n} className="rounded-xl border border-border bg-background p-4 border-t-2 border-t-primary/40">
              <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-muted-foreground/70">STEP {s.n}</p>
              <h4 className="mt-1.5 font-display text-[14.5px] font-semibold text-foreground leading-snug">{s.t}</h4>
              <p className="mt-1.5 text-[12.5px] text-muted-foreground leading-relaxed">{s.d}</p>
            </li>
          ))}
        </ol>

        <SpecFooter data={t.specFooter} />
      </div>
    </Section>
  );
}

function EntryRouter({ c }: SP) {
  const t = c.entry;
  return (
    <Section id="entry" className="bg-muted/20 border-y border-border/70">
      <div className="max-w-3xl">
        <p className="font-mono text-[10.5px] tracking-[0.2em] uppercase text-primary">{t.eyebrow}</p>
        <h2 className="mt-2 text-[20px] md:text-[22px] font-semibold text-foreground leading-snug">{t.title}</h2>
        <p className="mt-2 text-[13.5px] text-muted-foreground leading-relaxed">{t.sub}</p>
      </div>
      <div className="mt-7 grid sm:grid-cols-2 lg:grid-cols-3 gap-3 reveal">
        {t.routes.map((r) => (
          <div key={r.role} className="rounded-lg border border-border bg-background p-4 flex flex-col gap-2">
            <p className="font-mono text-[10.5px] tracking-[0.16em] uppercase text-primary">{r.role}</p>
            <a href={r.startAnchor} className="text-[13px] font-medium text-foreground hover:text-primary leading-snug">
              <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-muted-foreground me-1.5">{t.routeLabels.start} ›</span>
              {r.start}
            </a>
            <a href={r.alsoAnchor} className="text-[12px] text-muted-foreground hover:text-primary leading-snug">
              <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-muted-foreground/70 me-1.5">{t.routeLabels.also} ›</span>
              {r.also}
            </a>
            <p className="text-[12px] text-muted-foreground/85 italic leading-snug">
              <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-muted-foreground/60 me-1.5">× {t.routeLabels.wrong}</span>
              {r.wrong}
            </p>
            <a href={`mailto:${r.contact}`} className="mt-auto pt-2 border-t border-border/60 text-[12px] font-mono text-primary hover:underline underline-offset-2 break-all">
              {r.contact}
            </a>
          </div>
        ))}
      </div>
      <div className="mt-6 reveal rounded-lg border border-primary/30 bg-primary/5 p-4 flex flex-col md:flex-row md:items-center gap-3 md:gap-5">
        <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-primary shrink-0">{t.readinessLabel}</p>
        <p className="text-[12.5px] text-foreground/85 leading-relaxed flex-1">{t.readinessNote}</p>
        <a href={t.readinessLink.href} className="shrink-0 text-[12px] font-mono text-primary hover:underline underline-offset-2 whitespace-nowrap">
          {t.readinessLink.text} ›
        </a>
      </div>
    </Section>
  );
}

function ReviewerMap({ c }: SP) {
  const sec = c.reviewerMap.spec.labels.sectionLabel;
  const fh = c.reviewerMap.flagshipsHeaders;
  return (
    <Section
      id="reviewer-map"
      className="bg-background border-y-2 border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 opacity-[0.30] pointer-events-none" style={SPEC_GRID_BG} aria-hidden="true" />
      <div className="relative">
        <SpecSheetHeader spec={c.reviewerMap.spec} />
        <SectionHead eyebrow={c.reviewerMap.eyebrow} title={c.reviewerMap.title} sub={c.reviewerMap.sub} />

        {/* §01 Summary */}
        <div className="mt-14">
          <SwiftZone n={1} label={sec} title={c.reviewerMap.summaryTitle} sub={c.reviewerMap.summaryBody} />
        </div>

        {/* §02 The seven flagships */}
        <div className="mt-16">
          <SwiftZone n={2} label={sec} title={c.reviewerMap.flagshipsTitle} sub={c.reviewerMap.flagshipsSub} />
        </div>
        <div className="mt-5 reveal rounded-xl border border-border bg-background overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left">
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{fh.id}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{fh.name}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{fh.layer}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{fh.status}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{fh.proves}</th>
                  <th className="px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground text-right">{fh.jump}</th>
                </tr>
              </thead>
              <tbody>
                {c.reviewerMap.flagships.map((f) => (
                  <tr key={f.id} className="border-b border-border/60 last:border-b-0 align-top hover:bg-muted/30 transition-colors">
                    <td className="px-3 py-3 font-mono text-[11.5px] text-foreground/90 whitespace-nowrap">{f.id}</td>
                    <td className="px-3 py-3 font-medium text-foreground">{f.name}</td>
                    <td className="px-3 py-3 font-mono text-[11px] text-muted-foreground whitespace-nowrap">{f.layer}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-[0.12em] ${statusChipClass(f.status)}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(f.status)}`} aria-hidden="true" />
                        {f.statusLabel}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">{f.proves}</td>
                    <td className="px-3 py-3 text-right">
                      <a href={f.anchor} className="inline-flex items-center font-mono text-[11px] uppercase tracking-[0.14em] text-primary hover:underline whitespace-nowrap">
                        {f.anchor} ›
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* §03 Read by question */}
        <div className="mt-16">
          <SwiftZone n={3} label={sec} title={c.reviewerMap.questionsTitle} sub={c.reviewerMap.questionsSub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 gap-3 reveal">
          {c.reviewerMap.questions.map((q, i) => (
            <a
              key={q.q}
              href={q.anchor}
              className="block rounded-xl border border-border bg-background p-4 border-l-2 border-l-primary/40 hover:border-l-primary hover:bg-muted/30 transition-colors group"
            >
              <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-muted-foreground/70">
                <span className="text-primary">Q{String(i + 1).padStart(2, "0")}</span>
              </p>
              <h4 className="mt-1.5 font-display text-[15px] font-semibold text-foreground leading-snug">{q.q}</h4>
              <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed">{q.a}</p>
              <p className="mt-3 font-mono text-[10.5px] uppercase tracking-[0.14em] text-primary group-hover:underline">
                {q.anchor} ›
              </p>
            </a>
          ))}
        </div>

        {/* §04 Honesty contract */}
        <div className="mt-16">
          <SwiftZone n={4} label={sec} title={c.reviewerMap.honestyTitle} sub={c.reviewerMap.honestySub} />
        </div>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-4 gap-3 reveal">
          {c.reviewerMap.honestyItems.map((h) => (
            <div key={h.label} className="rounded-xl border border-border bg-background p-4">
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ${statusChipClass(h.tone)}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(h.tone)}`} aria-hidden="true" />
                {h.label}
              </span>
              <p className="mt-2.5 text-[13px] text-muted-foreground leading-relaxed">{h.body}</p>
            </div>
          ))}
        </div>

        <SpecFooter data={c.reviewerMap.specFooter} />
      </div>
    </Section>
  );
}

function ScenarioWalkthroughs({ c }: SP) {
  const sec = c.scenarios.spec.labels.sectionLabel;
  return (
    <Section
      id="scenarios"
      className="bg-background border-y-2 border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 opacity-[0.30] pointer-events-none" style={SPEC_GRID_BG} aria-hidden="true" />
      <div className="relative">
        <SpecSheetHeader spec={c.scenarios.spec} />
        <SectionHead eyebrow={c.scenarios.eyebrow} title={c.scenarios.title} sub={c.scenarios.sub} />

        {/* §00 Framework */}
        <div className="mt-14">
          <SwiftZone n={0} label={sec} title={c.scenarios.framework.title} sub={c.scenarios.framework.sub} />
        </div>

        {/* Legend */}
        <div className="mt-5 reveal flex flex-wrap items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.12em]">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${statusChipClass("live")}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass("live")}`} aria-hidden="true" />
            {c.scenarios.legendLive}
          </span>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${statusChipClass("phase2")}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass("phase2")}`} aria-hidden="true" />
            {c.scenarios.legendRoadmap}
          </span>
          <span className="text-muted-foreground/60 normal-case tracking-normal font-sans text-[11.5px]">
            · {c.scenarios.illustrativeNote}
          </span>
        </div>

        {/* §01–§05 Scenarios */}
        <div className="mt-10 space-y-12">
          {c.scenarios.list.map((s, idx) => (
            <div key={s.n} className="reveal">
              <SwiftZone n={idx + 1} label={sec} title={s.title} sub={s.persona} />

              {/* Roles strip */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted-foreground/70">
                  {c.scenarios.rolesLabel}
                </span>
                {s.roles.map((r) => (
                  <span
                    key={r}
                    className="inline-flex items-center rounded-md border border-border bg-muted/40 px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-foreground/80"
                  >
                    {r}
                  </span>
                ))}
              </div>

              {/* Steps as a vertical journey */}
              <ol className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-5">
                {s.steps.map((step, si) => (
                  <li
                    key={step.t}
                    className="relative rounded-xl border border-border bg-background p-4 border-t-2 border-t-primary/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-muted-foreground/70">
                        STEP {String(si + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] ${statusChipClass(step.status)}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(step.status)}`} aria-hidden="true" />
                        {step.status === "live" ? c.scenarios.legendLive : c.scenarios.legendRoadmap}
                      </span>
                    </div>
                    <h5 className="mt-2 font-display text-[14.5px] font-semibold text-foreground leading-snug">
                      {step.t}
                    </h5>
                    <p className="mt-1.5 text-[12.5px] text-muted-foreground leading-relaxed">{step.d}</p>
                    <p className="mt-3 pt-2 border-t border-border/50 font-mono text-[10.5px] tracking-[0.04em] text-muted-foreground/70 break-words">
                      <span className="text-primary/70">›</span> {step.audit}
                    </p>
                  </li>
                ))}
              </ol>

              {/* Outcome */}
              <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
                <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-primary mb-1.5">
                  ● {c.scenarios.outcomeLabel}
                </p>
                <p className="text-[14px] text-foreground leading-relaxed">{s.outcome}</p>
              </div>
            </div>
          ))}
        </div>

        <SpecFooter data={c.scenarios.specFooter} />
      </div>
    </Section>
  );
}

function HumanitarianSwift({ c }: SP) {
  const { isRtl } = useLanguage();
  const stepIcons = [Fingerprint, ScanFace, KeyRound, Network, Send, HandHeart, ShieldCheck];
  const laneIcons = [Building2, Network, Landmark, Eye];
  const readinessTone = (s: "live" | "phase2" | "future") =>
    s === "live"
      ? "border-primary/30 bg-primary/5 text-primary"
      : s === "phase2"
        ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
        : "border-border bg-muted/40 text-muted-foreground";
  const readinessDot = (s: "live" | "phase2" | "future") =>
    s === "live" ? "bg-primary" : s === "phase2" ? "bg-amber-500" : "bg-muted-foreground/60";
  const phaseChip = (p: "live" | "phase2") =>
    p === "live"
      ? "border-primary/30 bg-primary/10 text-primary"
      : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300";
  const sec = c.swift.spec.labels.sectionLabel;
  const specMeta = [
    { k: c.swift.spec.labels.protocol, v: c.swift.spec.protocolId, mono: true },
    { k: c.swift.spec.labels.version, v: c.swift.spec.version, mono: true },
    { k: c.swift.spec.labels.status, v: c.swift.spec.status },
    { k: c.swift.spec.labels.layer, v: c.swift.spec.layer, mono: true },
    { k: c.swift.spec.labels.origin, v: c.swift.spec.origin },
    { k: c.swift.spec.labels.classification, v: c.swift.spec.classification },
  ];
  const gridBg: React.CSSProperties = {
    backgroundImage:
      "linear-gradient(to right, hsl(var(--border) / 0.45) 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--border) / 0.45) 1px, transparent 1px)",
    backgroundSize: "32px 32px",
  };
  return (
    <Section
      id="coordination"
      className="bg-muted/40 border-y-2 border-border relative overflow-hidden"
    >
      <div
        className="absolute inset-0 opacity-[0.35] pointer-events-none"
        style={gridBg}
        aria-hidden="true"
      />
      <div className="relative">
        <OSLayerRibbon layer="coordination" />

        {/* Spec sheet header */}
        <div className="reveal rounded-xl border border-border bg-background/80 backdrop-blur-sm p-4 md:p-5 mb-10">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
            <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-muted-foreground">
              <span className="text-primary">●</span> {c.swift.spec.protocolId} ·{" "}
              <span className="text-foreground">{c.swift.spec.version}</span> ·{" "}
              {c.swift.spec.status}
            </p>
            <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-muted-foreground/70">
              {c.swift.spec.layer}
            </p>
          </div>
          <dl className="mt-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-3">
            {specMeta.map((m) => (
              <div key={m.k}>
                <dt className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-muted-foreground/70">
                  {m.k}
                </dt>
                <dd
                  className={`mt-0.5 text-[12px] text-foreground ${m.mono ? "font-mono" : ""}`}
                >
                  {m.v}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <SectionHead eyebrow={c.swift.eyebrow} title={c.swift.title} sub={c.swift.sub} />

        <div className="mt-6 reveal">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11.5px] font-medium text-amber-700 dark:text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            {c.swift.statusBadge}
          </span>
        </div>

      {/* §01 — Analogy */}
      <div className="mt-14">
        <SwiftZone n={1} label={sec} title={c.swift.analogy.quote} size="sm" />
      </div>
      <figure className="mt-5 reveal">
        <div className="surface-card p-7 md:p-9 relative overflow-hidden border-l-2 border-primary/40">
          <Quote
            className={`absolute top-4 ${isRtl ? "left-4" : "right-4"} h-12 w-12 text-primary/10`}
            aria-hidden="true"
          />
          <blockquote className="font-display text-[19px] md:text-[22px] leading-snug text-foreground text-balance max-w-3xl">
            “{c.swift.analogy.quote}”
          </blockquote>
          <figcaption className="mt-4 text-[11.5px] uppercase tracking-[0.16em] text-muted-foreground">
            {c.swift.analogy.attribution}
          </figcaption>
        </div>
      </figure>

      {/* §02 — Envelope schema (code block) */}
      <div className="mt-16">
        <SwiftZone n={2} label={sec} title={c.swift.envelope.title} sub={c.swift.envelope.sub} />
      </div>
      <div className="mt-5 reveal rounded-xl border border-border bg-background overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-border bg-muted/40">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-destructive/50" aria-hidden="true" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500/60" aria-hidden="true" />
            <span className="h-2.5 w-2.5 rounded-full bg-primary/60" aria-hidden="true" />
          </div>
          <p className="font-mono text-[11px] text-muted-foreground" dir="ltr">
            {c.swift.envelope.filename}
          </p>
          <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300 border border-amber-500/40 bg-amber-500/10 rounded px-1.5 py-0.5">
            {c.swift.spec.status}
          </span>
        </div>
        <pre
          className="overflow-x-auto p-4 md:p-5 font-mono text-[12px] leading-[1.7] text-foreground"
          dir="ltr"
        >
          <code>
            <span className="text-muted-foreground/70">{"{"}</span>
            {"\n"}
            {c.swift.envelope.lines.map((line, i) => (
              <React.Fragment key={line.k}>
                {"  "}
                <span className="text-primary">"{line.k}"</span>
                <span className="text-muted-foreground/70">: </span>
                <span className="text-foreground">{line.v}</span>
                {i < c.swift.envelope.lines.length - 1 ? (
                  <span className="text-muted-foreground/70">,</span>
                ) : null}
                <span className="text-muted-foreground/50">  // {line.c}</span>
                {"\n"}
              </React.Fragment>
            ))}
            <span className="text-muted-foreground/70">{"}"}</span>
          </code>
        </pre>
        <div className="border-t border-border bg-muted/30 px-4 py-2.5">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
            {c.swift.envelope.schemaCaption}
          </p>
        </div>
      </div>
      <ul className="mt-4 space-y-1.5 reveal">
        {c.swift.envelope.footnotes.map((f) => (
          <li
            key={f}
            className="flex items-start gap-2 text-[12px] text-muted-foreground leading-relaxed"
          >
            <Lock className="h-3 w-3 text-primary/70 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{f}</span>
          </li>
        ))}
      </ul>

      {/* §03 — Differentiation */}
      <div className="mt-16">
        <SwiftZone
          n={3}
          label={sec}
          title={c.swift.differentiation.title}
          sub={c.swift.differentiation.sub}
        />
      </div>
      <div className="mt-6 grid md:grid-cols-2 gap-4">
        <article className="surface-card p-5 reveal border-destructive/20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {c.swift.differentiation.notLabel}
          </p>
          <ul className="mt-4 space-y-2.5">
            {c.swift.differentiation.notList.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[13.5px] text-muted-foreground leading-relaxed">
                <XCircle className="h-4 w-4 text-destructive/70 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </article>
        <article className="surface-card p-5 reveal reveal-delay-1 border-primary/30">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            {c.swift.differentiation.isLabel}
          </p>
          <ul className="mt-4 space-y-2.5">
            {c.swift.differentiation.isList.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[13.5px] text-foreground leading-relaxed">
                <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </article>
      </div>

      {/* §04 — Network topology */}
      <div className="mt-16">
        <SwiftZone
          n={4}
          label={sec}
          title={c.swift.topology.title}
          sub={c.swift.topology.sub}
        />
      </div>
      <figure className="mt-5 reveal rounded-xl border border-border bg-background p-4 md:p-6">
        <svg
          viewBox="0 0 800 320"
          className="w-full h-auto"
          role="img"
          aria-label={c.swift.topology.title}
        >
          <defs>
            <marker
              id="rc-arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="hsl(var(--primary))" />
            </marker>
            <marker
              id="rc-arrow-muted"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="hsl(var(--muted-foreground))" opacity="0.6" />
            </marker>
          </defs>
          {/* Origin orgs (left) */}
          {[40, 130, 220].map((y, i) => (
            <g key={`o-${i}`}>
              <rect x="40" y={y} width="140" height="50" rx="6" fill="hsl(var(--background))" stroke="hsl(var(--border))" strokeWidth="1.5" />
              <text x="110" y={y + 22} textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="11" fill="hsl(var(--muted-foreground))">ORG-{String.fromCharCode(65 + i)}</text>
              <text x="110" y={y + 38} textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="9.5" fill="hsl(var(--muted-foreground))" opacity="0.7">issuer · ed25519</text>
            </g>
          ))}
          {/* Hub */}
          <g>
            <rect x="320" y="100" width="160" height="120" rx="10" fill="hsl(var(--primary) / 0.06)" stroke="hsl(var(--primary))" strokeWidth="1.8" />
            <text x="400" y="140" textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="10" fill="hsl(var(--primary))" fontWeight="600">RECOGNITION</text>
            <text x="400" y="156" textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="10" fill="hsl(var(--primary))" fontWeight="600">NETWORK</text>
            <text x="400" y="180" textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="9" fill="hsl(var(--muted-foreground))">routes signed envelopes</text>
            <text x="400" y="196" textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="9" fill="hsl(var(--muted-foreground))">under granted scope</text>
          </g>
          {/* Destination orgs (right) */}
          {[40, 130, 220].map((y, i) => (
            <g key={`d-${i}`}>
              <rect x="620" y={y} width="140" height="50" rx="6" fill="hsl(var(--background))" stroke="hsl(var(--border))" strokeWidth="1.5" />
              <text x="690" y={y + 22} textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="11" fill="hsl(var(--muted-foreground))">ORG-{String.fromCharCode(88 + i)}</text>
              <text x="690" y={y + 38} textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="9.5" fill="hsl(var(--muted-foreground))" opacity="0.7">receiver · scope-bound</text>
            </g>
          ))}
          {/* Lines: origins → hub */}
          {[65, 155, 245].map((y, i) => (
            <line key={`lo-${i}`} x1="180" y1={y} x2="320" y2={y < 160 ? 140 : 180} stroke="hsl(var(--primary))" strokeWidth="1.5" markerEnd="url(#rc-arrow)" />
          ))}
          {/* Lines: hub → destinations */}
          {[65, 155, 245].map((y, i) => (
            <line key={`ld-${i}`} x1="480" y1={y < 160 ? 140 : 180} x2="620" y2={y} stroke="hsl(var(--primary))" strokeWidth="1.5" markerEnd="url(#rc-arrow)" />
          ))}
          {/* Audit ledger below */}
          <g>
            <rect x="320" y="265" width="160" height="40" rx="6" fill="hsl(var(--background))" stroke="hsl(var(--muted-foreground))" strokeWidth="1.2" strokeDasharray="4 3" />
            <text x="400" y="289" textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="10" fill="hsl(var(--muted-foreground))">APPEND-ONLY LEDGER</text>
          </g>
          <line x1="400" y1="220" x2="400" y2="265" stroke="hsl(var(--muted-foreground))" strokeWidth="1.2" strokeDasharray="4 3" markerEnd="url(#rc-arrow-muted)" opacity="0.7" />
          {/* Side labels */}
          <text x="40" y="20" fontFamily="ui-monospace, monospace" fontSize="9.5" fill="hsl(var(--muted-foreground))" opacity="0.7">{c.swift.topology.originLabel.toUpperCase()}</text>
          <text x="760" y="20" textAnchor="end" fontFamily="ui-monospace, monospace" fontSize="9.5" fill="hsl(var(--muted-foreground))" opacity="0.7">{c.swift.topology.destLabel.toUpperCase()}</text>
        </svg>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-3">
          {c.swift.topology.legend.map((l) => (
            <div key={l.k} className="flex items-center gap-2 text-[11.5px] text-muted-foreground">
              {l.k === "envelope" ? (
                <span className="h-0.5 w-6 bg-primary" aria-hidden="true" />
              ) : (
                <span
                  className="h-0.5 w-6 border-t border-dashed border-muted-foreground/70"
                  aria-hidden="true"
                />
              )}
              <span>{l.label}</span>
            </div>
          ))}
        </div>
        <figcaption className="mt-3 text-[11.5px] text-muted-foreground italic">
          {c.swift.topology.footnote}
        </figcaption>
      </figure>

      {/* §05 — Protocol flow */}
      <div className="mt-16">
        <SwiftZone n={5} label={sec} title={c.swift.flow.title} sub={c.swift.flow.sub} />
      </div>
      <ol className="mt-6 grid md:grid-cols-2 lg:grid-cols-7 gap-3 lg:gap-2 items-stretch">
        {c.swift.flow.steps.map((step, i) => {
          const Icon = stepIcons[i] ?? CircleDot;
          const isLast = i === c.swift.flow.steps.length - 1;
          return (
            <li
              key={step.t}
              className="relative rounded-lg border border-border bg-background p-3.5 flex flex-col gap-2 reveal"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-6 w-6 rounded-md bg-primary/10 text-primary flex items-center justify-center text-[11px] font-mono font-semibold">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <Icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider ${phaseChip(step.phase)}`}
                >
                  {step.phase === "live" ? c.swift.flow.liveLabel : c.swift.flow.phase2Label}
                </span>
              </div>
              <h4 className="font-display text-[13.5px] font-semibold text-foreground">{step.t}</h4>
              <p className="text-[12px] text-muted-foreground leading-relaxed">{step.d}</p>
              {!isLast && (
                <ArrowRight
                  className={`hidden lg:block absolute top-1/2 -translate-y-1/2 ${isRtl ? "-left-2 rotate-180" : "-right-2"} h-3.5 w-3.5 text-muted-foreground/50`}
                  aria-hidden="true"
                />
              )}
            </li>
          );
        })}
      </ol>

      {/* §06 — Institutional handoff lanes */}
      <div className="mt-16">
        <SwiftZone n={6} label={sec} title={c.swift.handoff.title} sub={c.swift.handoff.sub} />
      </div>
      <div className="mt-6 grid md:grid-cols-2 lg:grid-cols-4 gap-3">
        {c.swift.handoff.lanes.map((lane, i) => {
          const Icon = laneIcons[i] ?? Building2;
          return (
            <article
              key={lane.actor}
              className={`surface-card p-5 reveal ${i % 2 ? "reveal-delay-1" : ""}`}
            >
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <h4 className="font-display text-[14.5px] font-semibold text-foreground">{lane.actor}</h4>
              </div>
              <p className="mt-3 text-[13px] text-muted-foreground leading-relaxed">{lane.role}</p>
              <div className="mt-4 pt-3 border-t border-border">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
                  {c.swift.handoff.scopeLabel}
                </p>
                <p className="mt-1 text-[12px] text-foreground/80 leading-relaxed">{lane.scope}</p>
              </div>
            </article>
          );
        })}
      </div>
      <p className="mt-4 text-[12.5px] text-muted-foreground italic max-w-3xl reveal">
        {c.swift.handoff.footnote}
      </p>

      {/* §07 — Consent + continuity */}
      <div className="mt-16">
        <SwiftZone n={7} label={sec} title={c.swift.consent.title} sub={c.swift.consent.sub} />
      </div>
      <div className="mt-6 grid md:grid-cols-2 lg:grid-cols-3 gap-3">
        {c.swift.consent.principles.map((p, i) => (
          <article
            key={p.t}
            className={`surface-card p-5 reveal ${i % 2 ? "reveal-delay-1" : ""}`}
          >
            <div className="flex items-center gap-2.5">
              <GitBranch className="h-4 w-4 text-primary" aria-hidden="true" />
              <h4 className="font-display text-[14.5px] font-semibold text-foreground">{p.t}</h4>
            </div>
            <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed text-pretty">{p.d}</p>
          </article>
        ))}
      </div>

      {/* §08 — Interoperability readiness */}
      <div className="mt-16">
        <SwiftZone n={8} label={sec} title={c.swift.readiness.title} sub={c.swift.readiness.sub} />
      </div>
      <div className="mt-6 grid md:grid-cols-3 gap-3">
        {c.swift.readiness.columns.map((col, i) => (
          <article
            key={col.label}
            className={`surface-card p-5 reveal ${i === 1 ? "reveal-delay-1" : ""} ${i === 2 ? "reveal-delay-2" : ""}`}
          >
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${readinessTone(col.status)}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${readinessDot(col.status)}`} aria-hidden="true" />
              {col.label}
            </span>
            <ul className="mt-4 space-y-2.5">
              {col.items.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-[12.5px] text-muted-foreground leading-relaxed"
                >
                  <CircleDot className="h-3 w-3 text-muted-foreground/60 shrink-0 mt-1" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <p className="mt-4 text-[12.5px] text-muted-foreground italic max-w-3xl reveal">
        {c.swift.readiness.caveat}
      </p>

      {/* §09 — Service pathway connector */}
      <div className="mt-16">
        <SwiftZone
          n={9}
          label={sec}
          title={c.swift.pathways.title}
          sub={c.swift.pathways.sub}
          size="sm"
        />
      </div>
      <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {c.swift.pathways.items.map((item, i) => (
          <Link
            key={item.href}
            href={item.href}
            className={`group surface-card p-4 reveal ${i % 2 ? "reveal-delay-1" : ""} hover:border-primary/40 transition`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-[13.5px] font-semibold text-foreground">
                {item.label}
              </span>
              <ArrowUpRight
                className={`h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition ${isRtl ? "-scale-x-100" : ""}`}
                aria-hidden="true"
              />
            </div>
            <p className="mt-1.5 text-[12px] text-muted-foreground leading-relaxed">{item.desc}</p>
          </Link>
        ))}
      </div>

      {/* §10 — Origin / Gaza-to-world */}
      <div className="mt-16">
        <SwiftZone n={10} label={sec} title={c.swift.origin.title} size="sm" />
      </div>
      <div className="mt-5 reveal">
        <div className="surface-card p-7 md:p-9 bg-gradient-to-br from-primary/5 via-card to-card border-l-2 border-primary/40">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
            {c.swift.origin.eyebrow}
          </p>
          <p className="mt-4 text-[14px] md:text-[15px] text-muted-foreground leading-relaxed max-w-3xl text-pretty">
            {c.swift.origin.body}
          </p>
        </div>
      </div>

      <p className="mt-10 text-center text-xs text-muted-foreground max-w-3xl mx-auto reveal">
        {c.swift.note}
      </p>

      {/* Spec footer */}
      <div className="mt-12 reveal rounded-xl border border-border bg-background/80 backdrop-blur-sm p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
          <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-muted-foreground">
            <span className="text-primary">●</span> {c.swift.specFooter.version}
          </p>
          <p className="font-mono text-[10.5px] tracking-[0.18em] uppercase text-muted-foreground/70">
            {c.swift.spec.layer} · {c.swift.spec.classification}
          </p>
        </div>
        <p className="mt-4 text-[13px] text-muted-foreground leading-relaxed max-w-3xl">
          {c.swift.specFooter.governance}
        </p>
        <p className="mt-3 text-[12.5px] text-foreground/80 leading-relaxed">
          {c.swift.specFooter.contact}
        </p>
      </div>
      </div>
    </Section>
  );
}

/* ============================================================ */
/* Roadmap — phased path to a global standard                    */
/* ============================================================ */

function Roadmap({ c }: SP) {
  const phaseIcons = [Flag, Map, Target, Rocket];
  return (
    <Section id="roadmap">
      <SectionHead eyebrow={c.roadmap.eyebrow} title={c.roadmap.title} sub={c.roadmap.sub} />
      <ol className="mt-14 grid md:grid-cols-2 gap-4" aria-label={c.roadmap.title}>
        {c.roadmap.phases.map((phase, i) => {
          const Icon = phaseIcons[i] ?? Flag;
          return (
            <li key={phase.n}>
              <article className={`surface-card p-6 h-full reveal ${i % 2 ? "reveal-delay-1" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`h-10 w-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        phase.live ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                        {c.roadmap.phaseLabel} {phase.n}
                      </p>
                      <h3 className="font-display text-[17px] font-semibold text-foreground mt-0.5 text-balance">
                        {phase.title}
                      </h3>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium flex-shrink-0 ${
                      phase.live
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        : "bg-muted text-muted-foreground border-dashed border-border"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${phase.live ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground/60"}`}
                      aria-hidden="true"
                    />
                    {phase.status}
                  </span>
                </div>
                <ul className="mt-4 space-y-2">
                  {phase.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-[13px] text-muted-foreground leading-relaxed">
                      <CheckCircle2
                        className={`h-3.5 w-3.5 mt-0.5 flex-shrink-0 ${phase.live ? "text-primary" : "text-muted-foreground/60"}`}
                        aria-hidden="true"
                      />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </li>
          );
        })}
      </ol>
      <p className="mt-10 text-center text-xs text-muted-foreground max-w-2xl mx-auto reveal">
        {c.roadmap.note}
      </p>
    </Section>
  );
}

function SectionHead({
  eyebrow,
  title,
  sub,
}: {
  eyebrow: string;
  title: string;
  sub?: string;
}) {
  return (
    <div className="max-w-3xl reveal">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-4 text-display-3 text-foreground text-balance">
        {title}
      </h2>
      {sub && (
        <p className="mt-5 text-lg text-muted-foreground leading-relaxed text-pretty">{sub}</p>
      )}
    </div>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="eyebrow">
      <span className="h-1 w-1 rounded-full bg-primary" />
      {children}
    </span>
  );
}

function Pill({
  children,
  tone = "default",
}: {
  children: React.ReactNode;
  tone?: "default" | "primary";
}) {
  const cls =
    tone === "primary"
      ? "border-primary/25 bg-primary/10 text-primary"
      : "border-border bg-card text-foreground";
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full border ${cls} text-[11.5px] font-medium`}
    >
      {children}
    </span>
  );
}

function Field({
  label,
  required,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  const t = useT();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor} className="text-[12.5px] font-medium text-foreground">
        {label}
        {required && (
          <span className="text-destructive ms-1" aria-hidden="true">
            *
          </span>
        )}
        {required && <span className="sr-only">{t("common.required")}</span>}
      </Label>
      {children}
      {hint && <p className="text-[11.5px] text-muted-foreground leading-snug">{hint}</p>}
    </div>
  );
}

/* ============================================================ */
/* Flagship additions                                            */
/* ============================================================ */

function HeroLiveTicker({ c }: SP) {
  const events = c.heroTicker.events;
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setIdx((i) => (i + 1) % events.length), 3200);
    return () => window.clearInterval(id);
  }, [events.length]);
  const ev = events[idx];
  return (
    <div
      className="mt-10 lg:mt-12 max-w-3xl rounded-xl border border-card-border bg-card/70 backdrop-blur-md px-4 py-2.5 flex items-center gap-3 shadow-sm"
      role="status"
      aria-live="polite"
    >
      <span className="shrink-0 inline-flex items-center gap-1.5 ps-0.5 pe-2 py-0.5 rounded-full bg-primary/10 border border-primary/20">
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-75 animate-ping" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary" />
        </span>
        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-primary">
          {c.heroTicker.label}
        </span>
      </span>
      <div key={ev.id} className="flex-1 min-w-0 flex items-baseline gap-2 ticker-fade">
        <span className="font-mono text-[11.5px] text-primary truncate" dir="ltr">
          {ev.id}
        </span>
        <span className="text-[12px] text-foreground truncate">{ev.action}</span>
      </div>
      <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">
        {ev.time}
      </span>
    </div>
  );
}

function IdentityJourney({ c }: SP) {
  const j = c.journey;
  return (
    <Section id="identity" className="relative overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent" />
      <OSLayerRibbon layer="identity" />
      <SectionHead eyebrow={j.eyebrow} title={j.title} sub={j.sub} />

      <div className="mt-14 grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.6fr)] gap-6 lg:gap-8 items-stretch">
        {/* Identity origin card */}
        <div className="surface-card p-7 lg:p-8 relative overflow-hidden reveal">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/8 via-transparent to-transparent pointer-events-none" />
          <div className="relative">
            <p className="text-[10.5px] font-semibold text-muted-foreground uppercase tracking-[0.18em]">
              {j.identityLabel}
            </p>
            <div className="mt-4 flex items-center gap-3">
              <div className="h-14 w-14 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-lg shadow-primary/30">
                <ScanFace className="h-7 w-7" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-lg font-semibold text-foreground truncate">
                  {j.identityName.split(" · ")[0]}
                </p>
                <p
                  className="font-mono text-[11.5px] text-primary mt-0.5 truncate"
                  dir="ltr"
                >
                  {j.identityName.split(" · ")[1]}
                </p>
              </div>
            </div>
            <ul className="mt-7 space-y-2.5 text-[12.5px]">
              {[j.captured, j.signed, j.scoped].map((line) => (
                <li key={line} className="flex items-start gap-2 text-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary mt-0.5 shrink-0" />
                  <span className="leading-snug">{line}</span>
                </li>
              ))}
            </ul>
            <div className="mt-7 pt-5 border-t border-card-border flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground truncate">
                {j.broadcast}
              </span>
              <span className="inline-flex items-center gap-1 text-primary">
                <Workflow className="h-3.5 w-3.5" />
                <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              </span>
            </div>
          </div>
        </div>

        {/* Partner panels */}
        <div className="grid sm:grid-cols-2 gap-3">
          {j.partners.map((p, i) => (
            <article
              key={p.name}
              className={`surface-card p-4 lg:p-5 relative reveal ${
                i % 3 === 1 ? "reveal-delay-1" : i % 3 === 2 ? "reveal-delay-2" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="font-display text-[14.5px] font-semibold text-foreground leading-tight">
                    {p.name}
                  </h4>
                  <p className="text-[11.5px] text-muted-foreground mt-0.5">{p.role}</p>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-[10px] font-semibold text-primary">
                  <span className="h-1 w-1 rounded-full bg-primary animate-pulse" />
                  {j.recognized}
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-dashed border-border space-y-1.5">
                <div className="flex items-baseline justify-between gap-3 text-[11px]">
                  <span className="text-muted-foreground shrink-0">{j.scopeLabel}</span>
                  <span className="font-mono text-foreground text-end truncate">{p.scope}</span>
                </div>
                <div className="flex items-baseline justify-between gap-3 text-[11px]">
                  <span className="text-muted-foreground shrink-0">{j.actionLabel}</span>
                  <span className="font-medium text-primary text-end truncate">{p.action}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <p className="mt-10 text-center text-[12.5px] text-muted-foreground max-w-3xl mx-auto reveal">
        {j.footer}
      </p>
    </Section>
  );
}

function GlobalReadiness({ c }: SP) {
  const icons = [
    <Network className="h-4 w-4" key="i0" />,
    <CloudCog className="h-4 w-4" key="i1" />,
    <Lock className="h-4 w-4" key="i2" />,
    <ShieldCheck className="h-4 w-4" key="i3" />,
    <Eye className="h-4 w-4" key="i4" />,
    <Accessibility className="h-4 w-4" key="i5" />,
    <Globe2 className="h-4 w-4" key="i6" />,
    <Wifi className="h-4 w-4" key="i7" />,
  ];
  return (
    <Section id="readiness">
      <SectionHead
        eyebrow={c.readiness.eyebrow}
        title={c.readiness.title}
        sub={c.readiness.sub}
      />
      <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 reveal">
        {c.readiness.items.map((it, i) => (
          <div
            key={it.t}
            className="group relative p-5 rounded-xl border border-card-border bg-card hover:border-primary/30 hover:-translate-y-0.5 transition-all"
          >
            <div className="flex items-center gap-2.5">
              <span className="h-7 w-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                {icons[i]}
              </span>
              <p
                className="font-display text-[13.5px] font-semibold text-foreground"
                style={{ unicodeBidi: "isolate" }}
              >
                {it.t}
              </p>
            </div>
            <p
              className="mt-3 text-[11.5px] text-muted-foreground leading-relaxed"
              style={{ unicodeBidi: "isolate" }}
            >
              {it.d}
            </p>
          </div>
        ))}
      </div>
    </Section>
  );
}

function PartnerPathways({ c, isRtl }: SP & { isRtl: boolean }) {
  const icons = [
    <HandHeart className="h-5 w-5" key="i0" />,
    <Globe2 className="h-5 w-5" key="i1" />,
    <Briefcase className="h-5 w-5" key="i2" />,
    <Landmark className="h-5 w-5" key="i3" />,
  ];
  return (
    <Section id="pathways">
      <SectionHead
        eyebrow={c.pathways.eyebrow}
        title={c.pathways.title}
        sub={c.pathways.sub}
      />
      <div className="mt-14 grid md:grid-cols-2 gap-4">
        {c.pathways.items.map((p, i) => (
          <article
            key={p.tag}
            className={`surface-card p-7 lg:p-8 group hover:-translate-y-0.5 transition-transform reveal ${
              i % 2 ? "reveal-delay-1" : ""
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="h-10 w-10 rounded-xl bg-primary/10 border border-primary/15 text-primary flex items-center justify-center">
                {icons[i]}
              </span>
              <span
                className="font-mono text-[10.5px] uppercase tracking-widest text-muted-foreground"
                style={{ unicodeBidi: "isolate" }}
              >
                {p.tag}
              </span>
            </div>
            <h3 className="mt-5 font-display text-[20px] lg:text-[22px] font-semibold text-foreground leading-tight tracking-tight">
              {p.title}
            </h3>
            <p className="mt-3 text-[13.5px] text-muted-foreground leading-relaxed">{p.copy}</p>
            <a
              href="#partner"
              className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary group-hover:gap-2.5 transition-all"
            >
              {p.cta}
              <ArrowRight className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} />
            </a>
          </article>
        ))}
      </div>
    </Section>
  );
}

function WhyNow({ c }: SP) {
  return (
    <section id="why-now" className="py-14 lg:py-20 px-5 lg:px-8 bg-muted/30 border-y border-border">
      <div className="container mx-auto max-w-7xl">
        <SectionHead eyebrow={c.whyNow.eyebrow} title={c.whyNow.title} />
        <div className="mt-12 grid lg:grid-cols-3 gap-8 lg:gap-10">
          {c.whyNow.cols.map((col, i) => (
            <div
              key={col.k}
              className={`relative reveal ${
                i === 1 ? "reveal-delay-1" : i === 2 ? "reveal-delay-2" : ""
              }`}
            >
              <div className="flex items-center gap-3 mb-5">
                <span className="font-mono text-[11px] tracking-widest text-primary" dir="ltr">
                  {col.k}
                </span>
                <div className="flex-1 h-px bg-border" />
              </div>
              <h3 className="font-display text-[22px] lg:text-[24px] font-semibold text-foreground leading-tight tracking-tight">
                {col.t}
              </h3>
              <p className="mt-4 text-[14.5px] text-muted-foreground leading-relaxed text-pretty">
                {col.d}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
