import * as vscode from 'vscode';
import { loadConfig, runPipeline, cleanOutput } from './pipeline';

export function activate(context: vscode.ExtensionContext) {
    // Main command: generate everything
    context.subscriptions.push(
        vscode.commands.registerCommand('codeflowMap.generate', async () => {
            const workspaceRoot = getWorkspaceRoot();
            if (!workspaceRoot) { return; }
            const config = loadConfig(workspaceRoot);

            await vscode.window.withProgress(
                {
                    location: vscode.ProgressLocation.Notification,
                    title: 'CodeFlow Map',
                    cancellable: true,
                },
                async (progress, token) => {
                    try {
                        const result = await runPipeline(config, progress, token);
                        vscode.window.showInformationMessage(
                            `CodeFlow Map: Generated ${result.flowCount} flows from ${result.functionCount} functions across ${result.fileCount} files.`
                        );
                    } catch (err) {
                        if (err instanceof vscode.CancellationError) {
                            vscode.window.showInformationMessage('CodeFlow Map: Generation cancelled.');
                        } else {
                            vscode.window.showErrorMessage(`CodeFlow Map: ${err instanceof Error ? err.message : String(err)}`);
                        }
                    }
                }
            );
        })
    );

    // Flows only
    context.subscriptions.push(
        vscode.commands.registerCommand('codeflowMap.generateFlows', async () => {
            const workspaceRoot = getWorkspaceRoot();
            if (!workspaceRoot) { return; }
            const config = loadConfig(workspaceRoot);

            await vscode.window.withProgress(
                {
                    location: vscode.ProgressLocation.Notification,
                    title: 'CodeFlow Map: Flows',
                    cancellable: true,
                },
                async (progress, token) => {
                    try {
                        const result = await runPipeline(config, progress, token, { flowsOnly: true });
                        vscode.window.showInformationMessage(
                            `CodeFlow Map: Generated ${result.flowCount} flows.`
                        );
                    } catch (err) {
                        if (err instanceof vscode.CancellationError) { return; }
                        vscode.window.showErrorMessage(`CodeFlow Map: ${err instanceof Error ? err.message : String(err)}`);
                    }
                }
            );
        })
    );

    // Logs only
    context.subscriptions.push(
        vscode.commands.registerCommand('codeflowMap.generateLogs', async () => {
            const workspaceRoot = getWorkspaceRoot();
            if (!workspaceRoot) { return; }
            const config = loadConfig(workspaceRoot);

            await vscode.window.withProgress(
                {
                    location: vscode.ProgressLocation.Notification,
                    title: 'CodeFlow Map: Logs',
                    cancellable: true,
                },
                async (progress, token) => {
                    try {
                        await runPipeline(config, progress, token, { logsOnly: true });
                        vscode.window.showInformationMessage('CodeFlow Map: Log maps generated.');
                    } catch (err) {
                        if (err instanceof vscode.CancellationError) { return; }
                        vscode.window.showErrorMessage(`CodeFlow Map: ${err instanceof Error ? err.message : String(err)}`);
                    }
                }
            );
        })
    );

    // Clean
    context.subscriptions.push(
        vscode.commands.registerCommand('codeflowMap.clean', async () => {
            const workspaceRoot = getWorkspaceRoot();
            if (!workspaceRoot) { return; }

            const confirm = await vscode.window.showWarningMessage(
                'CodeFlow Map: Delete all generated files in .copilot-map/?',
                { modal: true },
                'Delete'
            );
            if (confirm === 'Delete') {
                await cleanOutput(workspaceRoot);
                vscode.window.showInformationMessage('CodeFlow Map: Cleaned.');
            }
        })
    );
}

function getWorkspaceRoot(): string | undefined {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) {
        vscode.window.showErrorMessage('CodeFlow Map: No workspace folder open.');
        return undefined;
    }
    // If multi-root, let user pick
    if (folders.length === 1) {
        return folders[0].uri.fsPath;
    }
    // For now, use the first folder. TODO: add picker for multi-root
    return folders[0].uri.fsPath;
}

export function deactivate() {
    // nothing to clean up
}
