// The day files' house formatter, shared by the content tools.
/** The day files' house style: one cluster or reject per line, the lexicon wrapped at ~110 columns. */
export function format(day) {
  const inline = (v) => JSON.stringify(v).replace(/^\{"/, '{ "').replace(/\}$/, ' }').replace(/","/g, '", "').replace(/":/g, '": ').replace(/,"(\w+)":/g, ', "$1":');
  const wrap = (arr, pad) => {
    const lines = []; let cur = '';
    for (const s of arr.map((x) => JSON.stringify(x))) {
      if (cur && cur.length + s.length + 2 > 110) { lines.push(cur + ','); cur = s; } else cur = cur ? `${cur}, ${s}` : s;
    }
    if (cur) lines.push(cur);
    return lines.map((l) => pad + l).join('\n');
  };
  const prompt = (p) => {
    const rows = [];
    for (const [k, v] of Object.entries(p)) {
      if (k === 'clusters' || k === 'rejects') rows.push(`      "${k}": [\n${v.map((c) => `        ${inline(c)}`).join(',\n')}\n      ]`);
      else if (k === 'lexicon') rows.push(v.length ? `      "lexicon": [\n${wrap(v, '        ')}\n      ]` : '      "lexicon": []');
      else rows.push(`      "${k}": ${JSON.stringify(v)}`);
    }
    return `    {\n${rows.join(',\n')}\n    }`;
  };
  const top = Object.entries(day).map(([k, v]) => (k === 'prompts' ? `  "prompts": [\n${v.map(prompt).join(',\n')}\n  ]` : `  "${k}": ${JSON.stringify(v)}`));
  return `{\n${top.join(',\n')}\n}\n`;
}
