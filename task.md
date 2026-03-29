# Upgrade AI Context & Implement RBAC

- [x] Rewrite `gatherContext` in `ai.js`
  - [x] Support Admin & HR Officer Role (full access)
  - [x] Support Manager Role (department-restricted access)
  - [x] Support Employee Role (self-service access only)
  - [x] Remove old regex matching logic
- [x] Test the integration locally using the existing Node dev server
