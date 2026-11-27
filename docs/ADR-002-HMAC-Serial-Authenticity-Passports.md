# ADR-002: Tamper-Evident HMAC-SHA256 Digital Authenticity Passports in `.NET 10`

- **Status**: Accepted
- **Date**: 2026-11-28
- **Author**: Truong Van Tinh (Principal Solution Architect, TVT Studio)
- **Scope**: `backend/src/Chronos.Domain/Services/PassportCryptoService.cs`, `backend/src/Chronos.VaultApi/Program.cs`, `backend/tests/Chronos.VaultApi.Tests/VaultApiTests.cs`

---

## 1. Context & Threat Model

High-value bespoke mechanical timepieces (valued between `2.3B` and `4.4B VND` / `$92K–$175K USD`) are prime targets for secondary-market certificate forgery. Common attack vectors against printed or JSON authenticity certificates include:
1. **Serial Number Substitution**: Copying a genuine certificate and mutating `CHR-2026-7701` to `CHR-2026-7702`.
2. **Specification / Valuation Inflation**: Upgrading `"titanium"` to `"platinum"` or inflating `valuationVnd` after issuance.
3. **COSC Status Forgery**: Flipping `coscCertified: false` to `true` or modifying `coscMeanDailyRate` to pass ISO 3159 checks.
4. **Timing Side-Channel Attacks**: Exploiting non-constant-time string equality (`==`) during MAC verification to iteratively probe signature bytes.

---

## 2. Architectural Decision

### 2.1 Deterministic Canonical Payload Serialization
Before hashing or signing, `PassportCryptoService.BuildCanonicalPayload` constructs a strict pipe-delimited canonical representation binding **every** security-relevant field using `CultureInfo.InvariantCulture`:

```text
CHRONOS-PASSPORT-V2|{SERIAL}|{CALIBRE_ID}|{CALIBRE_CODE}|{CASE_METAL}|{DIAL_FINISH}|{STRAP}|{ENGRAVING}|{PASS|FAIL}|{MEAN_RATE_F2}|{VALUATION_VND}|{ISSUED_AT_ISO8601_UTC}
```

- Versioning (`CHRONOS-PASSPORT-V2`) prevents cross-protocol replay attacks and enables future schema upgrades without invalidating legacy passports.
- Explicit `InvariantCulture` formatting (`F2`, round-trip `"O"` UTC timestamp) guarantees identical byte sequences across Linux containers, Windows servers, and regional locales.

### 2.2 HMAC-SHA256 Signing & Constant-Time Verification
- **Issuance (`POST /api/v1/passports/issue`)**:
  1. Validates configuration against `HorologyCatalog`, sanitizes laser engraving (stripping HTML/non-ASCII, 24-char cap), computes authoritative valuation and 6-position ISO 3159 COSC audit.
  2. Generates cryptographically random serial (`RandomNumberGenerator.GetInt32` + 16-bit hex entropy) or validates caller-supplied `^CHR-2026-[A-Z0-9]{4,8}$`.
  3. Computes `SHA256.HashData` payload digest (for audit logs/QR display) and `HMACSHA256.HashData(secretKey, utf8Payload)` signature.
- **Verification (`POST /api/v1/passports/verify`)**:
  1. Reconstructs the canonical string from the submitted passport claim.
  2. Rejects malformed or wrong-length hex signatures (`!= 64` hex chars) early without throwing unhandled exceptions.
  3. Compares expected vs. provided 32-byte MAC using **`CryptographicOperations.FixedTimeEquals`** — neutralizing timing side-channel leaks.

### 2.3 Why HMAC-SHA256 Over Asymmetric Ed25519/RSA for Vault Sovereignty
| Criterion | HMAC-SHA256 (Selected) | Asymmetric Ed25519 / ECDSA |
| --- | --- | --- |
| Verification Latency | Sub-microsecond (`< 0.002 ms`), zero allocations | ~50–150 us per verification |
| Key Management | Single KMS/Vault secret (`CHRONOS_HMAC_SECRET`), trivial rotation | Public key distribution / PKI certificate lifecycle |
| Architecture Fit | Maison Sovereign Vault API verifies passports centrally via `/api/v1/passports/verify` | Better suited when offline third-party verifiers must verify without calling Maison API |

Should Chronos Horology later introduce offline boutique scanner devices requiring public-key verification, the versioned prefix (`CHRONOS-PASSPORT-V3`) allows introducing Ed25519 signatures alongside `CHRONOS-PASSPORT-V2` without breaking existing issued passports.

### 2.4 Production Persistence & Key Rotation Strategy
- `IPassportVaultLedger` abstracts storage cleanly: `InMemoryPassportVaultLedger` (`ConcurrentDictionary`) powers fast zero-dependency integration tests (`WebApplicationFactory<Program>`), while Docker Compose provisions `postgres:16-alpine` (durable ledger + audit log) and `redis:7-alpine` (sub-millisecond verification cache).
- Secret keys are injected exclusively via environment variable (`CHRONOS_HMAC_SECRET`) or cloud KMS (never hardcoded in production configs).

---

## 3. Verification Proof

All cryptographic invariants are continuously verified by `backend/tests/Chronos.VaultApi.Tests/VaultApiTests.cs` (`20` xUnit tests on `.NET 10.0.401`), explicitly testing:
- Authentic issuance & round-trip verification (`T14`, `T15`)
- Single-digit serial mutation rejection (`T16`)
- Valuation (`+1 VND`) & engraving tampering rejection (`T17`)
- Single-nibble signature bit-flip & malformed non-hex rejection (`T18`)
- Cross-key isolation between Key A and Key B (`T20`)
