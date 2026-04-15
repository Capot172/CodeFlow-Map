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
    'codeflow-feature.agent.md',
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
    'codeflow-feature',
];

const INSTRUCTIONS = [
    'codeflow-map.instructions.md',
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

    // Install instructions into .github/instructions/
    const instrDir = path.join(copilotDir, 'instructions');
    ensureDir(instrDir);

    for (const instr of INSTRUCTIONS) {
        const src = path.join(packageRoot, 'instructions', instr);
        const dest = path.join(instrDir, instr);
        if (fs.existsSync(src)) {
            copyFile(src, dest);
            console.log(`  Installed instructions: ${instr}`);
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

    // Install instructions into ~/.github/instructions/
    const instrDir = path.join(globalGithub, 'instructions');
    ensureDir(instrDir);

    for (const instr of INSTRUCTIONS) {
        const src = path.join(packageRoot, 'instructions', instr);
        const dest = path.join(instrDir, instr);
        if (fs.existsSync(src)) {
            copyFile(src, dest);
            console.log(`  Installed instructions: ${instr}`);
        }
    }

    console.log(`\nInstalled globally to ${globalGithub}`);
}

function main() {
    const args = process.argv.slice(2);

    // Help
    if (args.includes('--help') || args.includes('-h')) {
        console.log('CodeFlow Map — Copilot Skill Installer\n');
        console.log('Usage:');
        console.log('  codeflow-map install           Install to current project (.github/)');
        console.log('  codeflow-map install --global   Install to ~/.github/ (all projects)');
        console.log('\nOptions:');
        console.log('  --global, -g   Install globally to ~/.github/');
        console.log('  --help, -h     Show this help');
        process.exit(0);
    }

    // Handle when called as `codeflow-map install` or just `codeflow-map`
    const installIdx = args.indexOf('install');
    const flags = installIdx >= 0 ? args.slice(installIdx + 1) : args;

    const isGlobal = flags.includes('--global') || flags.includes('-g');

    console.log('CodeFlow Map — Copilot Skill Installer\n');

    if (isGlobal) {
        console.log('Installing globally...\n');
        installGlobal();
    } else {
        const projectDir = process.cwd();
        console.log(`Installing to ${projectDir}...\n`);
        installLocal(projectDir);
    }

    console.log('\nDone! CodeFlow Map agents and skills are now available in Copilot.');
    console.log('\nNext steps:');
    console.log('  @codeflow-analyzer   Analyze your codebase');
    console.log('  /codeflow-init       Start a structured development workflow');
    console.log('  /codeflow-feature    Add a feature to an existing codebase');
}

main();
