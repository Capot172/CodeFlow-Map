#!/usr/bin/env node

/**
 * CodeFlow Map installer — installs agents and commands into GitHub Copilot.
 *
 * Usage:
 *   npx codeflow-map install [--global]
 *   npx codeflow-map install [--local] (default)
 *
 * Local install: copies agents/commands into the current project's
 *   .github/copilot/ directory so Copilot picks them up.
 *
 * Global install: copies into the user's home Copilot config.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

const AGENTS = [
    'codeflow-analyzer.md',
    'codeflow-navigator.md',
    'codeflow-debugger.md',
    'codeflow-knowledge.md',
    'codeflow-updater.md',
];

const COMMANDS = [
    'codeflow-analyze.md',
    'codeflow-context.md',
    'codeflow-debug.md',
    'codeflow-logs.md',
    'codeflow-query.md',
    'codeflow-session.md',
    'codeflow-stats.md',
    'codeflow-trace.md',
    'codeflow-update.md',
];

function findPackageRoot() {
    // Walk up from this script to find the package root (where agents/ lives)
    let dir = __dirname;
    for (let i = 0; i < 5; i++) {
        if (fs.existsSync(path.join(dir, 'agents')) && fs.existsSync(path.join(dir, 'commands'))) {
            return dir;
        }
        dir = path.dirname(dir);
    }
    throw new Error('Could not find package root (expected agents/ and commands/ directories)');
}

function ensureDir(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

function copyFile(src, dest) {
    const content = fs.readFileSync(src, 'utf-8');
    fs.writeFileSync(dest, content, 'utf-8');
}

function installLocal(projectDir) {
    const packageRoot = findPackageRoot();
    const copilotDir = path.join(projectDir, '.github');

    // Install agents as instruction files
    const instructionsDir = path.join(copilotDir, 'instructions');
    ensureDir(instructionsDir);

    for (const agent of AGENTS) {
        const src = path.join(packageRoot, 'agents', agent);
        const dest = path.join(instructionsDir, agent);
        if (fs.existsSync(src)) {
            copyFile(src, dest);
            console.log(`  Installed agent: ${agent}`);
        }
    }

    // Install commands as prompt files
    const promptsDir = path.join(copilotDir, 'prompts');
    ensureDir(promptsDir);

    for (const cmd of COMMANDS) {
        const src = path.join(packageRoot, 'commands', 'codeflow', cmd);
        const dest = path.join(promptsDir, cmd);
        if (fs.existsSync(src)) {
            copyFile(src, dest);
            console.log(`  Installed command: ${cmd}`);
        }
    }

    // Ensure .copilot-map is in .gitignore
    const gitignorePath = path.join(projectDir, '.gitignore');
    if (fs.existsSync(gitignorePath)) {
        const content = fs.readFileSync(gitignorePath, 'utf-8');
        if (!content.includes('.copilot-map')) {
            fs.appendFileSync(gitignorePath, '\n# CodeFlow Map output\n.copilot-map/\n');
            console.log('  Added .copilot-map/ to .gitignore');
        }
    }

    console.log(`\nInstalled to ${copilotDir}`);
}

function installGlobal() {
    const homeDir = os.homedir();
    const packageRoot = findPackageRoot();

    // GitHub Copilot global instructions: ~/.github/copilot-instructions.md
    // and prompt files
    const globalGithub = path.join(homeDir, '.github');
    const instructionsDir = path.join(globalGithub, 'instructions');
    const promptsDir = path.join(globalGithub, 'prompts');

    ensureDir(instructionsDir);
    ensureDir(promptsDir);

    for (const agent of AGENTS) {
        const src = path.join(packageRoot, 'agents', agent);
        const dest = path.join(instructionsDir, agent);
        if (fs.existsSync(src)) {
            copyFile(src, dest);
            console.log(`  Installed agent: ${agent}`);
        }
    }

    for (const cmd of COMMANDS) {
        const src = path.join(packageRoot, 'commands', 'codeflow', cmd);
        const dest = path.join(promptsDir, cmd);
        if (fs.existsSync(src)) {
            copyFile(src, dest);
            console.log(`  Installed command: ${cmd}`);
        }
    }

    console.log(`\nInstalled globally to ${globalGithub}`);
}

function main() {
    const args = process.argv.slice(2);

    // Handle when called as `codeflow-map install`
    const installIdx = args.indexOf('install');
    const flags = installIdx >= 0 ? args.slice(installIdx + 1) : args;

    const isGlobal = flags.includes('--global') || flags.includes('-g');

    console.log('CodeFlow Map — Copilot Skill Installer\n');

    if (isGlobal) {
        console.log('Installing globally...\n');
        installGlobal();
    } else {
        const projectDir = process.cwd();
        console.log(`Installing locally to ${projectDir}...\n`);
        installLocal(projectDir);
    }

    console.log('\nDone! CodeFlow Map is now available as a Copilot skill.');
    console.log('Run `npx codeflow-map analyze .` or use /codeflow-analyze in Copilot Chat.');
}

main();
