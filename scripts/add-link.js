import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { randomBytes } from 'crypto';
import { execSync } from 'child_process';
import inquirer from 'inquirer';
import ogs from 'open-graph-scraper';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const linksFile = join(root, 'links.json');

function readLinks() {
  return JSON.parse(readFileSync(linksFile, 'utf-8'));
}

function writeLinks(data) {
  writeFileSync(linksFile, JSON.stringify(data, null, 2) + '\n', 'utf-8');
}

function guessType(ogsResult) {
  const ogType = ogsResult?.ogType ?? '';
  if (ogType.includes('video')) return 'video';
  if (ogType.includes('article')) return 'article';
  return 'website';
}

async function fetchMeta(url) {
  try {
    const { result, error } = await ogs({ url, timeout: 10000 });
    if (error) return null;
    return {
      title: result.ogTitle || result.dcTitle || null,
      description: result.ogDescription || result.dcDescription || null,
      ogType: result.ogType || null,
    };
  } catch {
    return null;
  }
}

async function main() {
  const data = readLinks();

  // Get URL
  let url = process.argv[2];
  if (!url) {
    const ans = await inquirer.prompt([{
      type: 'input',
      name: 'url',
      message: 'URL to add:',
      validate: v => v.startsWith('http') || 'Must be a full URL starting with http',
    }]);
    url = ans.url;
  }

  // Normalise trailing slash
  url = url.trim();

  // Check for duplicate
  const existing = data.links.find(l => l.url === url);
  if (existing) {
    const { proceed } = await inquirer.prompt([{
      type: 'confirm',
      name: 'proceed',
      message: `URL already exists (id: ${existing.id}). Add again anyway?`,
      default: false,
    }]);
    if (!proceed) {
      console.log('Aborted.');
      process.exit(0);
    }
  }

  // Fetch meta
  console.log(`Fetching meta for ${url}...`);
  const meta = await fetchMeta(url);

  let fetchedTitle = null;
  let fetchedDescription = null;

  if (!meta) {
    console.log('Could not fetch meta tags. Please enter details manually.');
    const manual = await inquirer.prompt([
      { type: 'input', name: 'title', message: 'Title:' },
      { type: 'input', name: 'description', message: 'Description:' },
    ]);
    fetchedTitle = manual.title || null;
    fetchedDescription = manual.description || null;
  } else {
    fetchedTitle = meta.title;
    fetchedDescription = meta.description;
    console.log(`  Title:       ${fetchedTitle ?? '(none)'}`);
    console.log(`  Description: ${fetchedDescription ?? '(none)'}`);
  }

  // Type
  const guessed = meta ? guessType(meta) : 'website';
  const { type } = await inquirer.prompt([{
    type: 'list',
    name: 'type',
    message: 'Type:',
    choices: ['article', 'video', 'website', 'tool', 'other'],
    default: guessed,
  }]);

  // Title override
  const { titleInput } = await inquirer.prompt([{
    type: 'input',
    name: 'titleInput',
    message: 'Title (leave blank to use fetched):',
    default: fetchedTitle ?? '',
  }]);
  const overrideTitle = titleInput && titleInput !== (fetchedTitle ?? '') ? titleInput : null;

  // Description override
  const { descInput } = await inquirer.prompt([{
    type: 'input',
    name: 'descInput',
    message: 'Description (leave blank to use fetched):',
    default: fetchedDescription ?? '',
  }]);
  const overrideDescription = descInput && descInput !== (fetchedDescription ?? '') ? descInput : null;

  // Build entry
  const entry = {
    id: randomBytes(4).toString('hex'),
    url,
    type,
    dateAdded: new Date().toISOString().slice(0, 10),
    fetched: {
      title: fetchedTitle,
      description: fetchedDescription,
    },
    override: {
      title: overrideTitle,
      description: overrideDescription,
    },
  };

  data.links.push(entry);
  // Sort newest first
  data.links.sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
  writeLinks(data);

  console.log(`\nAdded: ${entry.override.title ?? entry.fetched.title ?? url} (id: ${entry.id})`);

  // Offer to build
  const { runBuild } = await inquirer.prompt([{
    type: 'confirm',
    name: 'runBuild',
    message: 'Run build now?',
    default: true,
  }]);

  if (runBuild) {
    execSync('node scripts/build.js', { cwd: root, stdio: 'inherit' });
  }
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
