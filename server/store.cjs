const fs = require('node:fs');
const path = require('node:path');
const { splitFeatureVisual } = require('./split-feature-visual.cjs');
const { fillImageRatios } = require('./image-ratio.cjs');

const MAX_TIMER_DELAY = 2 ** 31 - 1;

// File-backed project storage. Reading also migrates old content and publishes due scheduled projects.
function createStore({ dataDir, seedFile }) {
  const storeFile = path.join(dataDir, 'portfolio.json');
  let timer = null;

  fs.mkdirSync(path.join(dataDir, 'uploads'), { recursive: true });
  if (!fs.existsSync(storeFile)) fs.copyFileSync(seedFile, storeFile);

  // The removed "gallery" block becomes a heading plus image blocks; the original file is kept once.
  function splitFeatureVisuals(data) {
    let changed = false;
    for (const record of data.projects) {
      let split = false;
      for (const key of ['draft', 'published']) {
        const next = splitFeatureVisual(record[key]);
        if (next !== record[key]) {
          record[key] = next;
          split = true;
        }
      }
      if (record.scheduled) {
        const next = splitFeatureVisual(record.scheduled.content);
        if (next !== record.scheduled.content) {
          record.scheduled.content = next;
          split = true;
        }
      }
      if (split) {
        record.revision++;
        changed = true;
      }
    }
    if (changed) {
      const backup = path.join(dataDir, 'portfolio.before-split-feature-visual.json');
      if (!fs.existsSync(backup)) fs.copyFileSync(storeFile, backup);
    }
    return changed;
  }

  function publishDue(data) {
    let changed = false;
    for (const project of data.projects) {
      if (project.scheduled && Date.parse(project.scheduled.at) <= Date.now()) {
        project.published = project.scheduled.content;
        project.scheduled = null;
        project.revision++;
        changed = true;
      }
    }
    return changed;
  }

  // One timer for the earliest scheduled publication replaces polling the file.
  function armTimer(data) {
    clearTimeout(timer);
    const due = Math.min(...data.projects.map(p => (p.scheduled ? Date.parse(p.scheduled.at) : Infinity)));
    if (!Number.isFinite(due)) return;
    timer = setTimeout(
      () => {
        try {
          read();
        } catch (error) {
          console.error('Scheduled publication failed:', error.message);
        }
      },
      Math.min(MAX_TIMER_DELAY, Math.max(0, due - Date.now()) + 5)
    );
    timer.unref();
  }

  function save(data) {
    fs.writeFileSync(storeFile + '.tmp', JSON.stringify(data, null, 2));
    fs.copyFileSync(storeFile, storeFile + '.bak');
    fs.renameSync(storeFile + '.tmp', storeFile);
    armTimer(data);
  }

  function read() {
    const data = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
    const migrated = splitFeatureVisuals(data);
    const published = publishDue(data);
    fillImageRatios(data, path.join(dataDir, 'uploads'));
    if (migrated || published) save(data);
    else armTimer(data);
    return data;
  }

  return { read, save, uploadsDir: path.join(dataDir, 'uploads') };
}

module.exports = { createStore };
