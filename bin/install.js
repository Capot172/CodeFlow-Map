#!/usr/bin/env node

/**
 * CodeFlow Map installer — installs agents and skills into GitHub Copilot.
 *
 * Usage:
 *   npx codeflow-map install [--global]
 *   npx codeflow-map install [--local] (default)
 *
 * Local install: copies agents and skills into the current project's
 *   .github/ directory so Copilot picks them up.
 *
 * Global install: copies into the user's home Copilot config.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

const AGENTS = [
    'codeflow-analyzer.agent.md',
    'codeflow-navigator.agent.md',
    'codeflow-debugger.agent.md',
    'codeflow-knowledge.agent.md',
    'codeflow-updater.agent.md',
    'codeflow-planner.agent.md',
    'codeflow-executor.agent.md',
    'codeflow-verifier.agent.md',
];

const SKILLS = [
    'codeflow-init',
    'codeflow-discuss',
    'codeflow-plan',
    'codeflow-execute',
    'codeflow-verify',
    'codeflow-autonomous',
    'codeflow-pause',
    'codeflow-resume',
];

function findPackageRoot() {
    // Walk up from this script to find the package root (where agents/ lives)
    let dir = __dirname;
    for (let i = 0; i < 5; i++) {
        if (fs.existsSync(path.join(dir, 'agents')) && fs.existsSync(path.join(dir, 'skills'))) {
            return dir;
        }
        dir = path.dirname(dir);
    }
    throw new Error('Could not find package root (expected agents/ and skills/ directories)');
}

function copyDir(srcDir, destDir) {
    ensureDir(destDir);
    const entries = fs.readdirSync(srcDir, { withFileTypes: true });
    for (const entry of entries) {
        const srcPath = path.join(srcDir, entry.name);
        const destPath = path.join(destDir, entry.name);
        if (entry.isDirectory()) {
            copyDir(srcPath, destPath);
        } else {
            copyFile(srcPath, destPath);
        }
    }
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

    // Install agents into .github/agents/
    const agentsDir = path.join(copilotDir, 'agents');
    ensureDir(agentsDir);

    for (const agent of AGENTS) {
        const src = path.join(packageRoot, 'agents', agent);
        const dest = path.join(agentsDir, agent);
        if (fs.existsSync(src)) {
            copyFile(src, dest);
            console.log(`  Installed agent: ${agent}`);
        }
    }

    // Install skills into .github/skills/
    for (const skill of SKILLS) {
        const srcSkillDir = path.join(packageRoot, 'skills', skill);
        const destSkillDir = path.join(copilotDir, 'skills', skill);
        if (fs.existsSync(srcSkillDir)) {
            copyDir(srcSkillDir, destSkillDir);
            console.log(`  Installed skill: ${skill}`);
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

    const globalGithub = path.join(homeDir, '.github');
    const agentsDir = path.join(globalGithub, 'agents');

    ensureDir(agentsDir);

    for (const agent of AGENTS) {
        const src = path.join(packageRoot, 'agents', agent);
        const dest = path.join(agentsDir, agent);
        if (fs.existsSync(src)) {
            copyFile(src, dest);
            console.log(`  Installed agent: ${agent}`);
        }
    }

    // Install skills into ~/.github/skills/
    for (const skill of SKILLS) {
        const srcSkillDir = path.join(packageRoot, 'skills', skill);
        const destSkillDir = path.join(globalGithub, 'skills', skill);
        if (fs.existsSync(srcSkillDir)) {
            copyDir(srcSkillDir, destSkillDir);
            console.log(`  Installed skill: ${skill}`);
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
    console.log('Use @codeflow-analyzer in Copilot Chat to analyze your codebase.');
    console.log('Use /codeflow-init to start a structured development workflow.');
}

main();
