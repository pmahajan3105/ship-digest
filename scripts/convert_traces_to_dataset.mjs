import fs from 'fs/promises';
import path from 'path';

function parseArgs(argv) {
  const out = { outBasename: null, inputs: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out' || a === '--out-basename') {
      out.outBasename = argv[i + 1] ?? null;
      i++;
      continue;
    }
    out.inputs.push(a);
  }
  return out;
}

function deriveOutBasenameFromInputPaths(inputPaths) {
  const joined = inputPaths.join(' ');
  if (joined.includes('/negative_sentiment/')) return 'negative_sentiment_dataset';
  if (joined.includes('/positive_sentiment/')) return 'positive_sentiment_dataset';
  return 'dataset';
}

function normalizeEmailFromInput(input) {
  if (!input) return null;
  // Root span format: { email: "..." }
  if (typeof input === 'object' && !Array.isArray(input) && typeof input.email === 'string') {
    return input.email;
  }
  // Some spans format: [{ role, content }, ...]
  if (Array.isArray(input)) {
    // Prefer the last user message
    for (let i = input.length - 1; i >= 0; i--) {
      const m = input[i];
      if (m && m.role === 'user' && typeof m.content === 'string') return m.content;
    }
    // Fallback: any content string
    for (let i = input.length - 1; i >= 0; i--) {
      const m = input[i];
      if (m && typeof m.content === 'string') return m.content;
    }
  }
  return null;
}

function pickExpectedFromTrace(traceArray) {
  // Prefer root span expected/output
  const root = traceArray.find((x) => x && x.is_root === true);
  if (root?.expected) return { root, expected: root.expected };
  if (root?.output) return { root, expected: root.output };

  // Fallback: any span expected/output
  const withExpected = traceArray.find((x) => x && x.expected);
  if (withExpected?.expected) return { root: withExpected, expected: withExpected.expected };

  const withOutput = traceArray.find((x) => x && x.output);
  if (withOutput?.output) return { root: withOutput, expected: withOutput.output };

  return { root: root ?? traceArray[0], expected: null };
}

async function main() {
  const { outBasename, inputs: inputPaths } = parseArgs(process.argv.slice(2));
  if (inputPaths.length === 0) {
    console.error('Usage: node scripts/convert_traces_to_dataset.mjs [--out <basename>] <trace1.json> <trace2.json> ...');
    process.exit(2);
  }

  const rows = [];

  for (const p of inputPaths) {
    const raw = await fs.readFile(p, 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      throw new Error(`Failed to parse JSON: ${p}: ${e?.message || e}`);
    }

    if (!Array.isArray(parsed)) {
      throw new Error(`Expected top-level JSON array in ${p}`);
    }

    const { root, expected } = pickExpectedFromTrace(parsed);
    const email = normalizeEmailFromInput(root?.input);

    rows.push({
      input: { email },
      expected: expected,
      metadata: {
        source_trace_file: path.basename(p),
        root_span_id: root?.root_span_id ?? null,
        span_id: root?.span_id ?? null,
        created: root?.created ?? null,
        model: root?.metadata?.model ?? root?.model ?? null,
        prompt_name: root?.metadata?.prompt_name ?? null,
      },
    });
  }

  // Sanity check
  const missingEmail = rows.filter((r) => !r.input?.email).length;
  if (missingEmail) {
    console.warn(`Warning: ${missingEmail} rows missing input.email`);
  }

  const base = outBasename ?? deriveOutBasenameFromInputPaths(inputPaths);
  const outJson = path.resolve(`converted/${base}.json`);
  const outJsonl = path.resolve(`converted/${base}.jsonl`);

  await fs.writeFile(outJson, JSON.stringify(rows, null, 2) + '\n', 'utf8');
  await fs.writeFile(outJsonl, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');

  console.log(`Wrote ${rows.length} rows:`);
  console.log(`- ${outJson}`);
  console.log(`- ${outJsonl}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
