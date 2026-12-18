# PrimaLabs provider for pi

Use PrimaLabs serverless models (Kimi K3.1 Pro and more) as a model provider in the
[pi coding agent](https://pi.dev).

## Install

    pi install npm:@primalabs-ai/pi-provider

## Set up

1. Get an API key at https://dashboard.primalabs.ai/signup
2. `export PRIMALABS_API_KEY=your-key`
3. Pick a PrimaLabs model with `/model`, or start with
   `pi --model primalabs/primalabs-ai/Kimi-K3.1-Pro`.

`pi --list-models primalabs` shows the available models. Interactive sessions refresh the
list from `GET https://api.primalabs.ai/v1/models`, including each model's context window,
output limit, image input and accepted reasoning levels. Model documentation:
https://docs.primalabs.ai/inference/models

pi shows $0 cost for PrimaLabs models: prices change often, so this package does not
report them. Your usage and billing are in the PrimaLabs dashboard.

Set `PRIMALABS_BASE_URL` to send requests to another endpoint, such as a proxy.

## What this package does

- Registers one model provider (`primalabs`) that uses pi's built-in OpenAI Chat
  Completions support. No tools, commands or background processes.
- pi sends your prompts, history, tool definitions and tool results to
  https://api.primalabs.ai/v1 (or `PRIMALABS_BASE_URL`) with your `PRIMALABS_API_KEY`.
  The extension itself calls only `GET /v1/models` on that endpoint, to refresh the
  model list.
- PrimaLabs does not store prompt or completion content. It keeps request metadata
  (model ID, timestamp, latency, token counts, key and account identifiers, HTTP
  status). Details: https://docs.primalabs.ai/platform/data-retention
- No telemetry, no dependencies beyond pi.

## License

MIT
