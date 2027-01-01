# Reclaim V1 requirements and acceptance register

The owner supplied 155 requirement points across 15 modules. IDs F001–F155 follow the uploaded order. C01–C21 preserve the original product register. Several points belong to more than one capability. Safety applies across workflows. Status reflects the 29 December 2026 audit of e88ce8c. The tracker contains file locations and the test matrix. A historical report is weaker evidence than a fresh end-to-end test. No row is certified for production.

## Original deliverables mapped to current requirements

| ID | Original deliverable | Feature numbers | Acceptance focus |
| --- | --- | --- | --- |
| C01 | Private accounts | 1,2,5 | Firebase sign-up and sign-in are wired. Prove cross-owner isolation at the database and file layer. |
| C02 | Judge entry | 3,4,16–18 | Create an expiring sandbox. Exit must purge only the temporary workspace. |
| C03 | Guided tour | 7,9,10,140 | Provide a skippable, restartable first visit that ends in two safe choices. |
| C04 | One-click sample data | 8,12 | Keep raw fixtures. Add confirmed replies and promises. Resolve the six-buyer brief against the eight-buyer pack. |
| C05 | Add invoices | 19–26 | Allow correction, hold and explicit rejection. Keep the original quote beside each field. |
| C06 | Exact calculations | 27–33,37–40 | Review dated payments and rounding with an accountant. Version the policy and show assumptions. |
| C07 | Buyer case file | 41–55,155 | Append typed records with source, time and supersession. Reconstruct prior views. |
| C08 | Today's list | 56–64 | Recompute from eligible balances. Explain each factor including promise history when sufficient. |
| C09 | Reply reader | 65–74,142–143 | Paste one message. Verify the exact quote and date before owner confirmation. |
| C10 | Promise reminders | 75–79 | Show a badge only after expiry and reconciliation. Never send an automatic reminder. |
| C11 | Smart drafts | 82–97,146–147,154 | Constrain the message to confirmed overdue items and revalidate before opening. |
| C12 | Complaint file | 98–104,107,148 | Trace every fact to a current confirmed record. Flag changing rules for review. |
| C13 | Gap alerts | 108–110,114 | Distinguish a missing document from a date supplied without evidence. |
| C14 | Conflict alerts | 111–113,115 | Show both sources and request reconciliation. A payment assertion cannot settle an invoice. |
| C15 | Mark payment received | 34–36 | Apply each confirmed payment once on its effective date. Preserve earlier periods. |
| C16 | File completeness | 105–106 | Explain the applicable denominator. Never estimate a probability of winning. |
| C17 | Promise reliability | 80–81 | Count kept over resolved. Withhold the rate below three resolved commitments. |
| C18 | Accountant's pack | 116–122 | A reviewer must reproduce each balance from a single versioned export. |
| C19 | Guided demo help | 11–15 | Provide a working next action at each step with source and producer labels. |
| C20 | Proof page | 123–132 | Compare the same engine with and without confirmed case history. Publish actual losses and limits. |
| C21 | Settings and account control | 6,133–141 | Persist settings per owner, restart the tour and verify complete deletion. |

## Detailed scope

### Authentication & Account Management

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F001 | Email and password sign-up. | Implemented But Untested | T01 |
| F002 | Email and password login. | Implemented But Untested | T01 |
| F003 | Continue as Judge (no sign-up). | Implemented But Untested | T01 |
| F004 | Private temporary judge sessions. | Partially Implemented | T02 |
| F005 | Individual user data isolation. | Broken | T02 |
| F006 | Full account deletion. | Pending | T02 |

### Onboarding & Demo Experience

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F007 | Guided first-time product tour. | Partially Implemented | T03 |
| F008 | Load sample data with one click. | Reported Complete | T03 |
| F009 | Start with an empty account. | Partially Implemented | T03 |
| F010 | Restart the guided tour. | Pending | T03 |
| F011 | Five-step interactive demo checklist. | Partially Implemented | T03 |
| F012 | Ready-made sample inputs. | Partially Implemented | T03 |
| F013 | Plain-English feature explanations. | Partially Implemented | T03 |
| F014 | Labels identifying who produced each result. | Partially Implemented | T03 |
| F015 | Next-step guidance. | Partially Implemented | T03 |
| F016 | Floating demo banner. | Partially Implemented | T03 |
| F017 | Reset demo functionality. | Partially Implemented | T03 |
| F018 | End demo functionality. | Pending | T03 |

### Invoice Management

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F019 | Upload invoice as PDF. | Implemented But Untested | T04 |
| F020 | Upload invoice as an image/photo. | Implemented But Untested | T04 |
| F021 | AI-powered invoice reading (OCR/extraction). | Implemented But Untested | T04 |
| F022 | Manual invoice entry. | Implemented But Untested | T04 |
| F023 | Extract invoice details. | Implemented But Untested | T04 |
| F024 | Extract delivery and acceptance dates. | Implemented But Untested | T04 |
| F025 | Review extracted information. | Implemented But Untested | T05 |
| F026 | Confirm or reject extracted information. | Partially Implemented | T05 |

### Financial Calculation Engine

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F027 | Invoice due-date calculation. | Reported Complete | T06 |
| F028 | Overdue-days calculation. | Reported Complete | T06 |
| F029 | Late-payment interest calculation. | Partially Implemented | T06 |
| F030 | Compound interest calculation. | Partially Implemented | T06 |
| F031 | Three-times-RBI-bank-rate calculation. | Reported Complete | T06 |
| F032 | Editable RBI bank rate. | Implemented But Untested | T07 |
| F033 | Tax deduction exposure flag. | Partially Implemented | T07 |
| F034 | Part-payment recording. | Implemented But Untested | T08 |
| F035 | Full-payment recording. | Implemented But Untested | T08 |
| F036 | Automatic recalculation after payment. | Partially Implemented | T08 |
| F037 | Display calculation working and formulas. | Reported Complete | T06 |
| F038 | Display bank rate used. | Reported Complete | T06 |
| F039 | As-of-date configuration. | Implemented But Untested | T06 |
| F040 | Whole-paise precision. | Partially Implemented | T06 |

### Buyer Case File Management

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F041 | Individual case file for every buyer. | Implemented But Untested | T09 |
| F042 | Invoice history. | Implemented But Untested | T09 |
| F043 | Payment history. | Implemented But Untested | T09 |
| F044 | Buyer communication history. | Pending | T09 |
| F045 | Promise history. | Pending | T09 |
| F046 | Confirmed buyer replies. | Pending | T09 |
| F047 | Calculation records. | Partially Implemented | T09 |
| F048 | Evidence and document references. | Partially Implemented | T09 |
| F049 | Missing-document records. | Partially Implemented | T09 |
| F050 | Conflict records. | Pending | T09 |
| F051 | Draft history. | Pending | T09 |
| F052 | Source attribution for every record. | Partially Implemented | T09 |
| F053 | Timestamped records. | Partially Implemented | T09 |
| F054 | Immutable record history. | Partially Implemented | T09 |
| F055 | Versioned corrections (new records replace old ones). | Pending | T09 |

### Dashboard & Today's Priority List

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F056 | Central dashboard. | Reported Complete | T10 |
| F057 | List of buyers requiring attention. | Implemented But Untested | T10 |
| F058 | Rank buyers by outstanding amount. | Reported Complete | T10 |
| F059 | Rank by overdue days. | Reported Complete | T10 |
| F060 | Rank by interest share. | Partially Implemented | T10 |
| F061 | Rank by tax exposure. | Reported Complete | T10 |
| F062 | Rank by promise reliability. | Pending | T10 |
| F063 | One-line explanation for each priority. | Reported Complete | T10 |
| F064 | Dynamic priority calculation. | Reported Complete | T10 |

### Buyer Reply Reader

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F065 | Paste buyer replies manually. | Pending | T11 |
| F066 | AI-powered reply analysis. | Pending | T11 |
| F067 | Promise detection. | Pending | T11 |
| F068 | Dispute detection. | Pending | T11 |
| F069 | Excuse detection. | Pending | T11 |
| F070 | Silence/unresponsive buyer identification. | Partially Implemented | T11 |
| F071 | Exact quotation extraction. | Pending | T11 |
| F072 | Suggested classification. | Pending | T11 |
| F073 | Validate extracted dates against quoted text. | Pending | T11 |
| F074 | Owner confirmation before recording findings. | Pending | T11 |

### Promise Tracking & Reminders

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F075 | Track confirmed payment promises. | Pending | T12 |
| F076 | Track promised payment dates. | Pending | T12 |
| F077 | Detect overdue promises. | Pending | T12 |
| F078 | Match promises against recorded payments. | Pending | T12 |
| F079 | Dashboard badge when a promise expires without matching payment. | Pending | T12 |
| F080 | Promise reliability calculation. | Pending | T12 |
| F081 | Show insufficient data when fewer than three promises are resolved. | Pending | T12 |

### Smart Follow-up Generation

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F082 | AI-generated email drafts. | Implemented But Untested | T13 |
| F083 | AI-generated WhatsApp drafts. | Implemented But Untested | T13 |
| F084 | Context-aware message generation. | Partially Implemented | T13 |
| F085 | Gentle payment reminder. | Implemented But Untested | T13 |
| F086 | Firm payment reminder. | Implemented But Untested | T13 |
| F087 | Final payment notice. | Implemented But Untested | T13 |
| F088 | Interest and tax consequence explanation. | Partially Implemented | T13 |
| F089 | Pre-complaint notice. | Implemented But Untested | T13 |
| F090 | Use buyer communication history. | Pending | T13 |
| F091 | Use overdue duration to determine message tone. | Reported Complete | T13 |
| F092 | Validate amounts and dates against the case file. | Partially Implemented | T14 |
| F093 | Owner review and approval. | Partially Implemented | T14 |
| F094 | Confirmation checkbox. | Implemented But Untested | T14 |
| F095 | Open draft in email application. | Partially Implemented | T14 |
| F096 | Open draft in WhatsApp. | Partially Implemented | T14 |
| F097 | Manual sending only. | Implemented But Untested | T14 |

### Complaint Preparation

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F098 | Generate complaint summary. | Implemented But Untested | T15 |
| F099 | Draft statement of facts. | Partially Implemented | T15 |
| F100 | Link every factual claim to confirmed records. | Pending | T15 |
| F101 | Show missing supporting documents. | Partially Implemented | T15 |
| F102 | Identify evidence gaps. | Partially Implemented | T15 |
| F103 | Identify conflicting statements. | Pending | T15 |
| F104 | MSE Facilitation Council complaint preparation. | Partially Implemented | T15 |
| F105 | Complaint file completeness meter. | Pending | T15 |
| F106 | Show document completeness (e.g. 6/9). | Pending | T15 |
| F107 | Clearly communicate legal verification requirements. | Implemented But Untested | T15 |

### Gap & Conflict Detection

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F108 | Detect missing written agreements. | Reported Complete | T16 |
| F109 | Detect missing proof of acceptance. | Partially Implemented | T16 |
| F110 | Detect missing invoices or supporting documents. | Pending | T16 |
| F111 | Detect buyer claims of payment without recorded payment. | Pending | T16 |
| F112 | Detect conflicting dates. | Pending | T16 |
| F113 | Detect conflicting payment information. | Pending | T16 |
| F114 | Generate gap alerts. | Reported Complete | T16 |
| F115 | Generate conflict alerts. | Pending | T16 |

### Accountant's Verification Pack

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F116 | Export all financial inputs. | Partially Implemented | T17 |
| F117 | Export calculated figures. | Implemented But Untested | T17 |
| F118 | Export formulas. | Implemented But Untested | T17 |
| F119 | Export assumptions. | Implemented But Untested | T17 |
| F120 | Export RBI bank rate used. | Implemented But Untested | T17 |
| F121 | Export supporting notes and record IDs. | Partially Implemented | T17 |
| F122 | Enable independent manual verification. | Partially Implemented | T17 |

### Proof & Benchmarking

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F123 | Dedicated proof page. | Pending | T18 |
| F124 | Stored results from real test runs. | Pending | T18 |
| F125 | Compare engine without case file. | Pending | T18 |
| F126 | Compare engine with case file. | Pending | T18 |
| F127 | Synthetic test cases. | Partially Implemented | T18 |
| F128 | Show improvements and benefits. | Pending | T18 |
| F129 | Show failures and limitations. | Pending | T18 |
| F130 | Optional live evaluation. | Pending | T18 |
| F131 | Live evaluation usage cap. | Pending | T18 |
| F132 | Fallback to stored results when live evaluation is unavailable. | Pending | T18 |

### Settings & Configuration

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F133 | Configure as-of date. | Implemented But Untested | T19 |
| F134 | Automatic India-based default date. | Reported Complete | T19 |
| F135 | Edit RBI bank rate. | Implemented But Untested | T19 |
| F136 | Supplier profile configuration. | Implemented But Untested | T19 |
| F137 | Micro/small enterprise classification. | Implemented But Untested | T19 |
| F138 | Trader status. | Implemented But Untested | T19 |
| F139 | Udyam details. | Partially Implemented | T19 |
| F140 | Restart product tour. | Pending | T19 |
| F141 | Account deletion. | Pending | T19 |

### AI Safety & Reliability

| ID | Requirement | Present evidence | Test |
| --- | --- | --- | --- |
| F142 | Reader output validation. | Partially Implemented | T20 |
| F143 | Checker validation of extracted dates. | Pending | T20 |
| F144 | Financial calculations exclusively through deterministic logic. | Partially Implemented | T20 |
| F145 | No unconfirmed AI extraction entering the case file as fact. | Partially Implemented | T20 |
| F146 | Writer output validation. | Partially Implemented | T21 |
| F147 | Reject unsupported amounts and dates. | Partially Implemented | T21 |
| F148 | Reject complaint claims without valid source links. | Pending | T21 |
| F149 | Manual entry fallback. | Implemented But Untested | T21 |
| F150 | Clearly labelled template fallback when AI is unavailable. | Implemented But Untested | T21 |
| F151 | AI usage limits per agent. | Partially Implemented | T22 |
| F152 | AI usage limits per user. | Pending | T22 |
| F153 | Daily AI usage limits. | Pending | T22 |
| F154 | No automatic communication. | Implemented But Untested | T09 |
| F155 | Preserve historical records. | Partially Implemented | T09 |

## Deferred by the owner

| Feature                                      | Priority        |
| -------------------------------------------- | --------------- |
| Import entire WhatsApp conversations         | Not now         |
| Settlement offer calculator                  | Not now         |
| Impact summary                               | Second priority |
| Hindi and Marathi messages                   | Second priority |
| Visual buyer timeline                        | Later           |
| Cost of delayed payment to supplier          | Later           |
| Accounting software integration              | Later           |
| Multi-client accountant dashboard            | Later           |
| Historical RBI bank-rate tracking            | Later           |
| Convert judge session into permanent account | Later           |
