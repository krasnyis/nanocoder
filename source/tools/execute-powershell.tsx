import {spawn} from 'node:child_process';
import {highlight} from 'cli-highlight';
import {Box, Text} from 'ink';
import React from 'react';

import ToolMessage from '@/components/tool-message';
import {isNanocoderToolAlwaysAllowed} from '@/config/nanocoder-tools-config';
import {ThemeContext} from '@/hooks/useTheme';
import {jsonSchema, tool} from '@/types/core';
import type {NanocoderToolExport} from '@/types/core';

// Check if pwsh (PowerShell 7+) is available, fallback to powershell.exe (5.1)
const getPowerShellExecutable = (): string => {
	// Try pwsh first (cross-platform PowerShell 7+)
	try {
		const {execSync} = require('node:child_process');
		execSync('pwsh -Version', {stdio: 'ignore'});
		return 'pwsh';
	} catch {
		// Fall back to Windows PowerShell 5.1
		return 'powershell.exe';
	}
};

const executeExecutePowershell = async (args: {
	command: string;
}): Promise<string> => {
	return new Promise((resolve, reject) => {
		const psExecutable = getPowerShellExecutable();
		const proc = spawn(psExecutable, [
			'-NoProfile',
			'-NonInteractive',
			'-ExecutionPolicy',
			'Bypass',
			'-Command',
			args.command,
		]);

		let stdout = '';
		let stderr = '';

		proc.stdout.on('data', (data: Buffer) => {
			stdout += data.toString();
		});

		proc.stderr.on('data', (data: Buffer) => {
			stderr += data.toString();
		});

		proc.on('close', (code: number | null) => {
			let fullOutput = '';

			// Include exit code information
			const exitCodeInfo = code !== null ? `EXIT_CODE: ${code}\n` : '';

			if (stderr) {
				fullOutput = `${exitCodeInfo}STDERR:
${stderr}
STDOUT:
${stdout}`;
			} else {
				fullOutput = `${exitCodeInfo}${stdout}`;
			}

			// Limit the context for LLM to first 2000 characters to prevent overwhelming the model
			const llmContext =
				fullOutput.length > 2000
					? fullOutput.substring(0, 2000) +
						'\n... [Output truncated. Use more specific commands to see full output]'
					: fullOutput;

			resolve(llmContext);
		});

		proc.on('error', error => {
			reject(new Error(`Error executing PowerShell command: ${error.message}`));
		});
	});
};

const executePowershellCoreTool = tool({
	description:
		'Execute a PowerShell command on Windows and return the output. Use this tool for Windows-specific commands, cmdlets, and file system operations.',
	inputSchema: jsonSchema<{command: string}>({
		type: 'object',
		properties: {
			command: {
				type: 'string',
				description:
					'The PowerShell command to execute. Can use PowerShell cmdlets like Get-ChildItem, Test-Path, etc.',
			},
		},
		required: ['command'],
	}),
	// High risk: PowerShell commands always require approval in all modes
	needsApproval: () => {
		// Check if this tool is configured to always be allowed
		if (isNanocoderToolAlwaysAllowed('execute_powershell')) {
			return false;
		}

		// Even in auto-accept mode, PowerShell commands should require approval for security
		return true;
	},
	execute: async (args, _options) => {
		return await executeExecutePowershell(args);
	},
});

// Create a component that will re-render when theme changes
const ExecutePowershellFormatter = React.memo(
	({args, result}: {args: {command: string}; result?: string}) => {
		const themeContext = React.useContext(ThemeContext);
		if (!themeContext) {
			throw new Error('ThemeContext is required');
		}
		const {colors} = themeContext;
		const command = args.command || 'unknown';

		try {
			highlight(command, {
				language: 'powershell',
				theme: 'default',
			});
		} catch {
			// Syntax highlighting failed, will use plain command
		}

		// Result is now a plain string (truncated output)
		let outputSize = 0;
		let estimatedTokens = 0;
		if (result) {
			outputSize = result.length;
			estimatedTokens = Math.ceil(outputSize / 4); // ~4 characters per token
		}

		const messageContent = (
			<Box flexDirection="column">
				<Text color={colors.tool}>⚡ execute_powershell</Text>

				<Box>
					<Text color={colors.secondary}>Command: </Text>
					<Text color={colors.primary}>{command}</Text>
				</Box>

				{result && (
					<Box>
						<Text color={colors.secondary}>Output: </Text>
						<Text color={colors.white}>
							{outputSize} characters (~{estimatedTokens} tokens sent to LLM)
						</Text>
					</Box>
				)}
			</Box>
		);

		return <ToolMessage message={messageContent} hideBox={true} />;
	},
);

const executePowershellFormatter = (
	args: {command: string},
	result?: string,
): React.ReactElement => {
	return <ExecutePowershellFormatter args={args} result={result} />;
};

const executePowershellValidator = (args: {
	command: string;
}): Promise<{valid: true} | {valid: false; error: string}> => {
	const command = args.command?.trim();

	// Check if command is empty
	if (!command) {
		return Promise.resolve({
			valid: false,
			error: '⚡ Command cannot be empty',
		});
	}

	// Check for extremely dangerous PowerShell commands
	const dangerousPatterns = [
		/Remove-Item.*-Recurse.*C:\\Windows/i, // Deleting Windows directory
		/Remove-Item.*-Recurse.*\\$/i, // Deleting root drives
		/Format-Volume/i, // Format disk volume
		/Clear-Disk/i, // Clear disk
		/Stop-Computer/i, // Shutdown computer
		/Restart-Computer/i, // Restart computer
		/Remove-WindowsFeature/i, // Remove Windows features
		/Disable-WindowsOptionalFeature/i, // Disable Windows features
		/Set-ExecutionPolicy.*Unrestricted/i, // Unrestricted execution policy
		/Invoke-Expression.*\$.*http/i, // Download and execute from web
		/iex.*\(.*http/i, // Shortened invoke-expression from web
		/Remove-Item.*-Force.*-Recurse.*C:\\/i, // Force recursive delete on system drive
	];

	for (const pattern of dangerousPatterns) {
		if (pattern.test(command)) {
			return Promise.resolve({
				valid: false,
				error: `⚡ Command contains potentially destructive operation: "${command}". This command is blocked for safety.`,
			});
		}
	}

	return Promise.resolve({valid: true});
};

export const executePowershellTool: NanocoderToolExport = {
	name: 'execute_powershell' as const,
	tool: executePowershellCoreTool,
	formatter: executePowershellFormatter,
	validator: executePowershellValidator,
};
