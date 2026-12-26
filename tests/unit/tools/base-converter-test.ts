import { module, test } from 'qunit';
import {
	allBases,
	apply,
	baseOf,
	flipBit,
	format,
	formatInWord,
	highestDigit,
	layout,
	minValue,
	operations,
	pattern,
	radixes,
	read,
	wordFitting,
	type Radix,
	type Reading,
} from 'delphitools-v2/components/tools/base-converter/base-number';

const [dec, hex, bin, oct] = radixes as [Radix, Radix, Radix, Radix];
const op = (title: string) => operations.find((o) => o.title === title)!;

module('Unit | Tool | base-converter', function () {
	test('read takes prefixes and separators, as BaseNumber.read', function (assert) {
		assert.deepEqual(read('0xff', dec), {
			kind: 'value',
			value: 255n,
		});
		assert.deepEqual(read('ff', hex), {
			kind: 'value',
			value: 255n,
		});
		assert.deepEqual(
			read('0b12', hex),
			{ kind: 'value', value: 0xb12n },
			'in hex, 0b is digits',
		);
		assert.deepEqual(read('0b101', dec), {
			kind: 'value',
			value: 5n,
		});
		assert.deepEqual(read("1_000 0'00", dec), {
			kind: 'value',
			value: 1_000_000n,
		});
		assert.deepEqual(read('0o17', bin), {
			kind: 'value',
			value: 15n,
		});
		assert.deepEqual(read('9', oct), {
			kind: 'invalid',
			character: '9',
		});
		assert.deepEqual(read('0x', dec), { kind: 'empty' });
		assert.deepEqual(read('', dec), { kind: 'empty' });
		assert.deepEqual(read('18446744073709551615', dec), {
			kind: 'value',
			value: (1n << 64n) - 1n,
		});
		assert.deepEqual(read('18446744073709551616', dec), {
			kind: 'tooLarge',
		});
	});

	test('read takes a leading minus sign in every base', function (assert) {
		const value = (n: bigint): Reading => ({
			kind: 'value',
			value: n,
		});
		assert.deepEqual(read('-1', dec), value(-1n));
		assert.deepEqual(read('- 1_000', dec), value(-1000n));
		assert.deepEqual(read('-ff', hex), value(-255n));
		assert.deepEqual(read('-0xff', dec), value(-255n));
		assert.strictEqual(baseOf('-0xff', dec), hex);
		assert.deepEqual(read('-0', dec), value(0n));
		assert.deepEqual(read('-', dec), { kind: 'empty' });
		for (const text of ['--1', '1-', '1-1', '0x-1'])
			assert.deepEqual(
				read(text, dec),
				{ kind: 'invalid', character: '-' },
				text,
			);
		assert.deepEqual(
			read('ffff', hex),
			value(65535n),
			'digits alone stay unsigned',
		);
		assert.deepEqual(
			read('-9223372036854775808', dec),
			value(minValue),
		);
		assert.deepEqual(read('-9223372036854775809', dec), {
			kind: 'tooLarge',
		});
	});

	test('a negative number reads back in every base', function (assert) {
		for (const radix of radixes)
			for (const n of [-1n, -128n, -40000n, minValue])
				for (const prefixed of [false, true])
					assert.deepEqual(
						read(
							format(
								n,
								radix,
								prefixed,
							),
							radix,
						),
						{ kind: 'value', value: n },
						format(n, radix, prefixed),
					);
	});

	test("a negative number shows as two's complement in its word", function (assert) {
		const lines = (n: bigint, word: number) =>
			radixes.map((radix) => formatInWord(n, radix, word));
		assert.deepEqual(lines(-1n, 8), [
			'-1',
			'0xFF',
			'0b11111111',
			'0o377',
		]);
		assert.deepEqual(lines(-42n, 16), [
			'-42',
			'0xFFD6',
			'0b1111111111010110',
			'0o177726',
		]);
		assert.strictEqual(
			formatInWord(minValue, hex, 64),
			'0x8000000000000000',
		);
		assert.deepEqual(
			lines(123456n, 32),
			allBases(123456n),
			'a positive one is not padded',
		);
	});

	test('the word leaves room for the sign bit', function (assert) {
		const cases: [bigint, number][] = [
			[-1n, 8],
			[-128n, 8],
			[-129n, 16],
			[-32768n, 16],
			[-32769n, 32],
			[-(1n << 31n), 32],
			[-(1n << 31n) - 1n, 64],
			[minValue, 64],
		];
		for (const [n, word] of cases)
			assert.strictEqual(wordFitting(n), word, String(n));
	});

	test('a flipped bit keeps a negative number in its word', function (assert) {
		assert.strictEqual(flipBit(-1n, 0, 16), -2n);
		assert.strictEqual(flipBit(-1n, 15, 16), 32767n);
		assert.strictEqual(
			flipBit(32767n, 15, 16),
			65535n,
			'a positive one stays unsigned',
		);
	});

	test('operations take the bits of a negative number', function (assert) {
		const a = pattern(-16n, 8);
		assert.strictEqual(a, 0xf0n);
		assert.strictEqual(apply(op('NOT'), a, undefined, 0, 8), 15n);
		assert.strictEqual(apply(op('AND'), a, 0x3cn, 0, 8), 0x30n);
		assert.strictEqual(apply(op('>>'), a, undefined, 4, 8), 0xfn);
	});

	test('format, highest digits and word sizes', function (assert) {
		assert.strictEqual(format(255n, hex, true), '0xFF');
		assert.strictEqual(format(5n, bin), '101');
		assert.deepEqual(radixes.map(highestDigit), [
			'9',
			'F',
			'1',
			'7',
		]);
		assert.strictEqual(wordFitting(0n), 8);
		assert.strictEqual(wordFitting(255n), 8);
		assert.strictEqual(wordFitting(256n), 16);
		assert.strictEqual(wordFitting((1n << 64n) - 1n), 64);
		assert.strictEqual(
			allBases(123456n).join(' · '),
			'123456 · 0x1E240 · 0b11110001001000000 · 0o361100',
		);
	});

	test('operations stay within the word', function (assert) {
		assert.strictEqual(apply(op('NOT'), 0n, undefined, 0, 8), 255n);
		assert.strictEqual(
			apply(op('NOT'), 0n, undefined, 0, 64),
			(1n << 64n) - 1n,
		);
		assert.strictEqual(apply(op('<<'), 0x80n, undefined, 1, 8), 0n);
		assert.strictEqual(apply(op('<<'), 1n, undefined, 8, 8), 0n);
		assert.strictEqual(
			apply(op('>>'), 0xf0n, undefined, 4, 8),
			0xfn,
		);
		assert.strictEqual(
			apply(op('AND'), 12n, undefined, 0, 8),
			undefined,
			'waits for B',
		);
		assert.strictEqual(apply(op('XOR'), 12n, 10n, 0, 8), 6n);
		assert.strictEqual(apply(op('OR'), 12n, 10n, 0, 8), 14n);
		assert.strictEqual(apply(op('AND'), 12n, 10n, 0, 8), 8n);
	});

	test('layout picks the longest comfortable line', function (assert) {
		const tall = layout(64, [true], false, 340, 400);
		assert.strictEqual(tall.perLine, 16);
		assert.true(tall.cell > 16);
		assert.strictEqual(
			layout(32, [true], false, 900, 200).perLine,
			32,
		);
		assert.true(layout(16, [true], false, 2000, 2000).cell <= 40);
	});
});
