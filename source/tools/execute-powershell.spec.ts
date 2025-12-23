import test from 'ava';
import {executePowershellTool} from './execute-powershell.js';

test('executePowershellTool has correct name', t => {
	t.is(executePowershellTool.name, 'execute_powershell');
});

test('executePowershellTool can execute simple command', async t => {
	const result = (await executePowershellTool.tool.execute!(
		{command: 'Write-Output "Hello"'},
		{toolCallId: 'test', messages: []},
	)) as string;

	t.true(result.includes('Hello'));
});

test('executePowershellTool includes exit code', async t => {
	const result = (await executePowershellTool.tool.execute!(
		{command: 'Write-Output "test"'},
		{toolCallId: 'test', messages: []},
	)) as string;

	t.true(result.includes('EXIT_CODE'));
});

test('executePowershellTool handles errors gracefully', async t => {
	const result = (await executePowershellTool.tool.execute!(
		{command: 'Get-NonExistentCommand'},
		{toolCallId: 'test', messages: []},
	)) as string;

	t.true(result.includes('STDERR') || result.includes('EXIT_CODE'));
});
