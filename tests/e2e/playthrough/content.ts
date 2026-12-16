/**
 * The game's real content, read from data/ on disk the way the build bundles it (every
 * `data/<folder>/*.json` without the `_` examples, plus `data/numbers.json`, in path order). The
 * playthrough uses it to decide its next click and to predict the state the game must reach.
 */
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Content } from '../../../src/core/content';
import { isExampleFile, loadCatalogue, loadNumbers, type RawFile } from '../../../src/data/load';

export const REPO = fileURLToPath(new URL('../../..', import.meta.url));

function readFiles(): RawFile[] {
  return globSync(['data/*/*.json', 'data/numbers.json'], { cwd: REPO })
    .map((match) => match.replaceAll('\\', '/'))
    .sort()
    .map((path) => ({ path, text: readFileSync(`${REPO}/${path}`, 'utf8') }));
}

const files = readFiles().filter((file) => !isExampleFile(file.path));

export const content: Content = { catalogue: loadCatalogue(files), numbers: loadNumbers(files) };
