# Three-step plan: did money or a gift affect a vote?

**Status:** Draft research and product design  
**Scope assumption:** U.S. House and Senate members and federal roll-call votes, because CivicTrace is built around federal campaign finance and congressional records.

## Research question

For one identified member and one specific roll-call vote, do reliable records show only that a donor or political committee supported the member and favored the same policy, or do they show evidence that a payment or gift was exchanged for, intended to influence, or changed the member’s action?

The plan separates three different claims:

1. **Alignment:** a supporter’s known interests match the member’s vote.
2. **Influence:** evidence suggests the support may have affected the member’s conduct.
3. **Bribery:** a legal finding establishes bribery under the applicable law.

Money plus a matching vote, even when the payment came first, establishes neither influence nor bribery by itself. CivicTrace can organize and assess public evidence; it cannot determine a person’s criminal guilt. The statutory and legal tests depend on the conduct and theory involved. For federal officials, 18 U.S.C. § 201 addresses bribery and gratuities; court decisions including *McDonnell* and *McCormick* give important context for official acts and campaign contributions. *Snyder* construes a different statute, § 666, for state and local officials, so this plan does not treat it as the rule for congressional cases. This is a research design, not legal advice.

## Why this fits CivicTrace

CivicTrace already connects campaign funding, outside spending, funder positions, lobbying records, and legislative actions. The new work should be a source-backed **case file** beside those connections, not a new member grade. It should preserve the project’s existing distinction between a documented funding link and a claim that money caused a vote.

## The three steps

### Step 1 — Define and verify one money-to-vote case

Start with a precise, testable case rather than a broad claim about a politician or industry.

**Record the question.** Name the member, the exact House or Senate roll call, the bill or amendment at issue, the vote date, the alleged payer, the alleged benefit, and the proposed connection. State what evidence would support the claim and what evidence would weaken it.

**Classify the financial channel.** Do not combine different forms of support:

- A contribution reported by the candidate’s authorized committee.
- A contribution from a traditional PAC or party committee.
- A bundled contribution, where the bundle and its reporting source can be verified.
- A Super PAC or other independent expenditure supporting the member or opposing an opponent.
- A personal gift, travel, meal, payment, or benefit to the member or another person or entity.
- A contribution or benefit after the vote, which may raise a different question from a payment made or promised before it.

For each item, capture the reported amount or estimated value, transaction and report dates, recipient, committee identity, source link, and any uncertainty. Distinguish when a payment was made from when it was disclosed. Do not treat a Super PAC’s independent spending as money received by a campaign; the FEC describes Super PACs as independent-expenditure-only committees that do not make direct or coordinated contributions to candidates.

**Verify the official act.** Use the official roll-call record for the actual vote. Identify the version of the bill, amendment, or resolution and the specific policy consequence at issue. A broad bill title or a public statement is not a substitute for the vote record.

**Check identity and source quality.** Confirm the member’s identity, the committee’s FEC identity, the recipient, the event date, and whether the item is a filed record, a news report, a court document, or an unverified claim. Keep the original source and access date. Mark missing, amended, late, or conflicting records as unresolved.

**Step 1 output — verified case sheet:**

| Field | What the reviewer records |
|---|---|
| Member and office | Name, chamber, state or district, stable profile ID |
| Official action | Bill/amendment, roll-call ID, date, recorded vote |
| Supporter | PAC/committee/entity or private-donor aggregate, with source ID |
| Support type | Direct contribution, independent expenditure, gift, travel, other |
| Benefit | Amount/value, recipient, transaction date, report date, uncertainty |
| Policy interest | The supporter’s documented interest in the specific measure |
| Sources | Primary records first, with links, dates, and record identifiers |
| Initial claim | The narrowest claim the available records could support |

**Hold the case** if the roll call, payee, supporter identity, or timing cannot be verified. A hold is “unknown,” not a clean record or proof of misconduct.

### Step 2 — Reconstruct the timeline and test whether the money explains the vote

Build a dated timeline around the specific vote. Include the payment or gift, public statements, lobbying contacts, meetings, bill changes, amendment activity, the vote, and any later benefit. Separate direct evidence from inference.

**Look for evidence of a connection.** Where public and lawfully available, review contemporaneous communications, meeting calendars, lobbying filings, testimony, court filings, official ethics records, legislative drafts, and statements by the member, donor, staff, or witnesses. A meeting or a shared policy position can be context; it does not itself prove an exchange. Record who said or did what, when, and which primary record supports it.

**Test whether the member’s position changed.** Compare the member’s prior votes and public position on the same issue with the vote under review. Ask whether the contribution preceded a documented change, whether the member had already committed to the same position, and whether the member’s conduct differed from similar members facing the same party and legislative circumstances. A vote that matches a donor’s long-standing position may show alignment without showing the donor changed the member’s mind.

**Write down competing explanations.** At minimum, check:

- Party leadership, caucus pressure, or a procedural strategy.
- The member’s prior ideology, campaign platform, and public explanation.
- Constituents’ views, district or state interests, and local economic effects.
- Committee role, bill text, amendments, and other provisions in a larger package.
- Similar votes by members who did not receive the same support.
- The possibility that the donor chose a recipient who already agreed with them.
- The possibility that a contribution followed the vote or reflected ordinary fundraising rather than an agreement.

**Use counterfactuals carefully.** For an individual case, prior votes, comparable members, and unrelated votes can test whether the story is plausible. They cannot reveal a private agreement on their own. For a larger research study, CivicTrace could predefine matched comparisons across many members and votes, control for party, ideology, constituency, committee role, election timing, and issue, and test unrelated votes as placebos. That could estimate a pattern of association or influence across a group; it still could not prove that a particular legislator accepted a bribe.

**Minimum causal evidence rule.** Do not say that money “made” the member vote a certain way unless the record contains evidence beyond donation-plus-vote coincidence. A claim of an exchange needs specific evidence connecting the benefit to the official action or intended action, such as a corroborated promise, request, agreement, or contemporaneous communication. The exact legal significance must be reviewed under the applicable law. A change in vote after a contribution is a lead to investigate, not proof of causation.

**Step 2 output — evidence timeline and alternatives:**

| Date | Event | Source | What it supports | What it does not establish |
|---|---|---|---|---|
| YYYY-MM-DD | Contribution, meeting, communication, bill event, or vote | Primary record link | Specific fact supported by the record | Any inference the record cannot support |

At the end, list the strongest evidence for influence, the strongest evidence against it, missing records, and the best alternative explanation.

### Step 3 — Review independently and publish a carefully bounded finding

Have two reviewers assess the case independently. They should check source accuracy, donor and committee identity, dates, the exact vote, whether the cited material is an allegation or a finding, and whether alternative explanations are represented fairly. Resolve disagreements in a written review note. Obtain legal review before using a criminal-law label or describing a case as actual bribery.

Use evidence statuses that do not imply guilt:

| Status | Meaning | Permitted public wording |
|---|---|---|
| **No supported link** | Required records are missing or the proposed connection is not supported. | “CivicTrace could not verify a link from the records reviewed.” |
| **Funding and policy alignment** | A verified financial relationship and an aligned position or vote are documented. | “The committee supported the member; its documented position aligned with this vote. These records do not show the contribution changed the vote.” |
| **Sequence or influence indicators** | Timing, a change in position, contact, or other circumstantial evidence merits further review, but no exchange is established. | “The timeline raises a question about possible influence. Public records reviewed do not establish an exchange.” |
| **Corroborated exchange evidence** | Specific, corroborated records indicate a possible promise or exchange tied to an official action, but no final legal determination is identified. | Describe the records and their status as an allegation, investigation, or unresolved evidence. Do not state that bribery occurred. |
| **Official disposition** | A court or authorized body has made a finding or issued a decision. | State the exact body, finding, date, appeal/status, and legal category. Keep a charge, ethics finding, settlement, and conviction distinct. |

Reserve an unqualified statement that a person committed **bribery** for an applicable, documented legal determination, and report its precise status. An indictment or ethics inquiry is an allegation or proceeding, not a conviction. A finding of an ethics-rule violation is not automatically a criminal bribery finding. If a matter is under investigation or charged, say so and link the primary record.

**Step 3 output — publishable case file:**

1. **Headline:** “Money and [member]’s vote on [measure]” — no accusation in the headline unless a legal finding supports it.
2. **At a glance:** member, vote, supporter category, type and timing of support, evidence status, last reviewed date.
3. **What the records show:** concise facts with a source link attached to each material claim.
4. **Timeline:** dated table of payment, contact, legislative events, and vote.
5. **Evidence for and against influence:** separate sections; include the best counterevidence and plausible alternatives.
6. **What cannot be concluded:** explicitly say whether the records do not establish an agreement, intent, or causal effect.
7. **Review and corrections:** reviewer roles, source versions, unresolved disputes, correction history, and next review date.

## Data and publication rules

- Use FEC filings for campaign receipts, PAC identities, and outside spending; Congress.gov and official House/Senate records for bills and roll calls; official ethics and financial disclosures for gifts and travel; and primary lobbying, court, and agency records when they bear on a specific case.
- Keep direct candidate contributions separate from Super PAC spending. Do not infer coordination from shared interests, timing, or a common donor alone.
- Follow CivicTrace’s current policy of not publicly displaying ordinary individual donor names or addresses; aggregate individual-donor data as the project currently does. Name committees and organizations where the source and project rules permit it.
- Show source, date, uncertainty, and record type for each fact. Preserve corrections instead of silently overwriting earlier published claims.
- Do not create an overall “bribery score.” A numeric score would blur legal findings, circumstantial evidence, and simple alignment.
- If a state or local official is added later, first define that jurisdiction’s gift, campaign-finance, and criminal laws separately. Federal standards should not be applied automatically.

## Feasible first pilot

Before any implementation, manually prepare a small set of case files: several public cases with official dispositions, several cases that show funding and policy alignment without a known finding, and comparison cases without the alleged payment. Include cases with different outcomes and parties. The pilot should check whether reviewers can consistently distinguish alignment, circumstantial indicators, corroborated exchange evidence, and official findings. Track source coverage and reviewer disagreement; do not advertise predictive accuracy from a small, selected set.

## Scope boundaries

This plan does not determine guilt, establish a secret agreement from campaign-finance data, rank members by corruption, or infer that all donors expect a vote in return. It does not treat lobbying, donations, independent spending, lawful gifts, or an aligned vote as bribery on their own. Its initial unit of analysis is one federal member, one reported benefit, and one specific congressional vote.

## Primary references

- [18 U.S.C. § 201 — Bribery of public officials and witnesses](https://uscode.house.gov/us/usc/t18/s201/)
- [*McDonnell v. United States*, 579 U.S. 550 (2016)](https://www.supremecourt.gov/opinions/boundvolumes/579BV.pdf#page=582)
- [*McCormick v. United States*, 500 U.S. 257 (1991)](https://www.govinfo.gov/content/pkg/USREPORTS-500/pdf/USREPORTS-500-257.pdf)
- [*Snyder v. United States* (2024)](https://www.supremecourt.gov/opinions/23pdf/23-108_8n5a.pdf)
- [FEC OpenFEC API and campaign-finance data](https://api.open.fec.gov/developers/)
- [FEC guide to Super PACs](https://www.fec.gov/help-candidates-and-committees/filing-pac-reports/registering-super-pac/)
- [Congress.gov API](https://api.congress.gov/)
- [House Committee on Ethics: gifts](https://ethics.house.gov/gifts/)
- [House Committee on Ethics: campaign contributions and contributors](https://ethics.house.gov/manual/campaign-contributions-and-contributors/)
