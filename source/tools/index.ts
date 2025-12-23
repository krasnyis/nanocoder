import {createFileTool} from '@/tools/create-file';
import {deleteLinesTool} from '@/tools/delete-lines';
import {executeBashTool} from '@/tools/execute-bash';
import {executePowershellTool} from '@/tools/execute-powershell';
import {fetchUrlTool} from '@/tools/fetch-url';
import {findFilesTool} from '@/tools/find-files';
import {insertLinesTool} from '@/tools/insert-lines';
import {getDiagnosticsTool} from '@/tools/lsp-get-diagnostics';
import {readFileTool} from '@/tools/read-file';
import {replaceLinesTool} from '@/tools/replace-lines';
import {searchFileContentsTool} from '@/tools/search-file-contents';
import {webSearchTool} from '@/tools/web-search';
import type {
	AISDKCoreTool,
	NanocoderToolExport,
	ToolHandler,
} from '@/types/index';
import React from 'react';

// Array of all tool exports from individual tool files
// Each tool exports: { name, tool, formatter?, validator? }
const allTools: NanocoderToolExport[] = [
	readFileTool,
	createFileTool,
	insertLinesTool,
	replaceLinesTool,
	deleteLinesTool,
	executeBashTool,
	executePowershellTool,
	webSearchTool,
	fetchUrlTool,
	findFilesTool,
	searchFileContentsTool,
	getDiagnosticsTool,
];

// Export native AI SDK tools registry (for passing directly to AI SDK)
export const nativeToolsRegistry: Record<string, AISDKCoreTool> =
	Object.fromEntries(allTools.map(t => [t.name, t.tool]));

// Export handlers for manual execution (human-in-the-loop)
// These are extracted from the AI SDK tools' execute functions
export const toolRegistry: Record<string, ToolHandler> = Object.fromEntries(
	allTools.map(t => [
		t.name,
		// Extract the execute function from the AI SDK tool
		// biome-ignore lint/suspicious/noExplicitAny: Dynamic typing required
		async (args: any) => {
			// Call the tool's execute function with a dummy options object
			// The actual options will be provided by AI SDK during automatic execution
			// biome-ignore lint/suspicious/noExplicitAny: Dynamic typing required
			return await (t.tool as any).execute(args, {
				toolCallId: 'manual',
				messages: [],
			});
		},
	]),
);

// Export formatter registry for the UI
export const toolFormatters: Record<
	string,
	(
		// biome-ignore lint/suspicious/noExplicitAny: Dynamic typing required
		args: any,
	) =>
		| string
		| Promise<string>
		| React.ReactElement
		| Promise<React.ReactElement>
> = allTools.reduce(
	(acc, t) => {
		if ('formatter' in t && t.formatter) {
			acc[t.name] = t.formatter;
		}
		return acc;
	},
	{} as Record<
		string,
		(
			// biome-ignore lint/suspicious/noExplicitAny: Dynamic typing required
			args: any,
		) =>
			| string
			| Promise<string>
			| React.ReactElement
			| Promise<React.ReactElement>
	>,
);

// Export validator registry
export const toolValidators: Record<
	string,
	// biome-ignore lint/suspicious/noExplicitAny: Dynamic typing required
	(args: any) => Promise<{valid: true} | {valid: false; error: string}>
> = allTools.reduce(
	(acc, t) => {
		if ('validator' in t && t.validator) {
			acc[t.name] = t.validator;
		}
		return acc;
	},
	{} as Record<
		string,
		// biome-ignore lint/suspicious/noExplicitAny: Dynamic typing required
		(args: any) => Promise<{valid: true} | {valid: false; error: string}>
	>,
);
