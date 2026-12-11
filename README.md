# vibeslop.ceo

A fictional IRC terminal for Sooey, an AI CEO selling subscriptions for the end of digital trust.

Run `npm install` and `npm run dev` for local development. Run `npm run lint`
and `npm run build` to check the site and produce the static export in `out/`.
GitHub Pages publishes that directory on pushes to main.

Live chat needs a WebGPU browser with sufficient GPU memory. On explicit boot,
WebLLM downloads the selected Qwen3.5 checkpoint and caches its artifacts in
the browser. The boot video is cached separately and shown only on the boot card.
Inference and the #standup channel topic are generated in a Web Worker. Chat lives in tab memory and
clears on refresh. The model options are 2B, 4B, and 9B.

The security-camera footage, still, and sound effects are adapted from the
[OR13 brand assets](https://or13.io/).
