---
trigger: always_on
---

# Never redefine preference API

Never redefine preference API:

```typescript
const preferences = getPreferenceValues<Preferences>();
```

Don't manually define Preferences for `getPreferenceValues()`  or commends Argument interface.

Never manually define Preferences or `Arguments` types, and instead rely on Raycast's auto-generated types from `package.json`.
