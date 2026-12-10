# Security

The pilot implements password hashing with scrypt, optional local and required hosted TOTP, replay prevention, HTTP-only sessions, sign-in throttling, role checks on private actions and query scoping. Workbooks are checked for type, size, unsupported content, formulas in mapped cells and value bounds. Directory exports are formula-escaped and audited. Production secrets belong outside version control.

Before accepting live data in a hosted deployment, complete an independent review of transport and storage encryption, session handling, proxy and rate limits, content security policy, workbook scanning, backup and recovery, operational access and incident response. No external authentication, notification or AI provider is enabled.
