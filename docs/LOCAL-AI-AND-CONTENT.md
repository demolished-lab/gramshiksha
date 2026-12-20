# Local AI and governed content delivery

## Local-first LFM3-Omni path

GramShiksha treats on-device AI as an enhancement, never as a requirement for learning. The browser checks WebGPU, storage, and quota before offering the optional local model download. Quantized LFM3-Omni weights are cached locally by the tested WebGPU runtime; the model is not downloaded on low-end devices or in data-saver mode unless the learner explicitly chooses it.

The local coach receives the selected lesson context, learner language, class, board, and goal. It may simplify, create practice, or produce revision guidance, but it must stay grounded in approved lesson material. It must not silently replace the official lesson or invent citations. GramShiksha keeps a deterministic fallback for every action.

The browser must never receive a provider secret. If a device cannot run the local runtime, the product can use deterministic rules or an explicitly configured server-side model with a clear privacy notice.

## NotebookLM

GramShiksha does not automate a Gmail or NotebookLM login, store Google cookies, or use undocumented NotebookLM APIs. A learner may:

1. export or copy material from their own NotebookLM account;
2. authorize the opt-in Google Drive Picker to select one exported document; or
3. share selected text to the GramShiksha PWA.

Only the learner-selected content enters GramShiksha. Publishing it to the shared catalog requires teacher/admin review and source-of-content metadata.

## External videos and illustrations

External sources are accepted only as one of:

- a direct official/creator-authorized embed;
- a public-domain or permissively licensed asset stored with its license record;
- a source URL displayed with attribution and opened in a controlled reader; or
- an uploaded original work that passes the existing approval workflow.

GramShiksha must not scrape, download, rehost, remove branding from, or misrepresent copyrighted content from YouTube, GitHub, Facebook, X/Twitter, Reddit, or other platforms. A native GramShiksha wrapper may provide the surrounding lesson, transcript, notes, quiz, progress tracking, and source attribution, while the original embed remains the original provider's media.

## Review record

Every seeded lesson/media item should record: board, class, subject, language, source URL, creator/provider, license or permission basis, reviewer, review status, and last verification date. Unreviewed external content remains private to its author.
