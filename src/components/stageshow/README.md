# Stageshow kit (vendored)

Copied from Stageshow (MIT, Benji Taylor; see `LICENSE`) by way of Leadsort's landing page, to draw faux product demos such as the `chat-demo` pattern.

Local changes:

- Removed `brands/` and `parts/BrandMark.*`: brand artwork has its own licenses.
- Added `// @ts-nocheck` to each file. It is upstream code, typed for looser settings than these projects. Exclude this folder from ESLint in the project that installs it.

To update, copy the upstream `kit/` again and repeat both changes.
