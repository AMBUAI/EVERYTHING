import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {PDFDocument} from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {searchTools} from '../src/registry/search.ts';
import {TOOLS_BATCH_03} from '../src/registry/toolsBatch03.ts';
import {ALL_TOOLS, getBatchTools} from '../src/registry/toolsRegistry.ts';
import {
  buildGeoQrPayload,
  buildMailtoQrPayload,
  buildSearchablePdfFromOcrPages,
  buildTelQrPayload,
  buildUrlQrPayload,
  buildVCard30,
  buildWifiQrPayload,
  calcQrContrast,
  computeGs1CheckDigit,
  computeInverseHomography,
  estimateSkewAngleDeg,
  parseBusinessCardText,
  parseReceiptText,
  validateAndNormalizeBarcode,
  validateQrPayload,
  warpPerspectiveRgba,
} from '../src/suites/suite08-camera/cameraEngines.ts';
import {
  csvToJson,
  evaluateRegexSafe,
  explainCronExpression,
  explainRegexTokens,
  formatCssSafe,
  formatHtmlSafe,
  formatJsSafe,
  formatSqlSafe,
  formatXmlSafe,
  generateUuidV4,
  generateUuidV7,
  jsonArrayToCsv,
  parseAndConvertColor,
  validateAndFormatJson,
} from '../src/suites/suite09-dev/devEngines.ts';
import {
  analyzeRandomness,
  analyzeUrlSafetyLocal,
  decryptFileEnvelope,
  decryptTextEnvelope,
  encryptFileEnvelopeV2,
  encryptTextEnvelope,
  estimatePasswordStrength,
  evaluateSecurityHeaders,
  generateEncryptionKey,
  generatePassphrase,
  generateRandomToken,
  generateSecurePassword,
  inspectAndCleanTrackingUrl,
  inspectFilePrivacyMetadata,
  inspectMagicBytes,
  luhnCheck,
  parsePemCertificateInfo,
  redactSensitiveText,
} from '../src/suites/suite10-security/securityEngines.ts';
import {
  buildRepaymentSchedule,
  calcBreakEven,
  calcCompoundInterest,
  calcDiscount,
  calcDownPayment,
  calcGst,
  calcInflation,
  calcLoanAffordability,
  calcLoanEmi,
  calcLumpSum,
  calcMortgage,
  calcProfitLoss,
  calcRecurringDeposit,
  calcSavingsGoal,
  calcSimpleInterest,
  calcSipReturn,
  calcTax,
  convertCurrencyAmount,
} from '../src/suites/suite11-finance/financeEngines.ts';
import {validateBackupPayload} from '../src/storage/db.ts';
import {calculateMolarMass} from '../src/suites/suite16-education/elements.ts';

test('Batch 03 Registry & Routing: >= 590 total tools (including later batches), 100 Batch 03 tools (#201..#300), unique IDs & explicit routes', () => {
  assert.ok(ALL_TOOLS.length >= 590);
  assert.equal(getBatchTools('batch-01').length, 100);
  assert.equal(getBatchTools('batch-02').length, 100);
  const b3 = getBatchTools('batch-03');
  assert.equal(b3.length, 100);
  assert.equal(b3[0].batchNumber, '201');
  assert.equal(b3[b3.length - 1].batchNumber, '300');

  const nums = new Set(b3.map((t) => Number(t.batchNumber)));
  for (let n = 201; n <= 300; n++) {
    assert.ok(nums.has(n), `Missing Batch 03 tool #${n}`);
  }

  const seenIds = new Set<string>();
  for (const t of ALL_TOOLS) {
    assert.equal(seenIds.has(t.id), false, `Duplicate ID: ${t.id}`);
    seenIds.add(t.id);
  }

  const suitesDir = path.resolve(process.cwd(), 'src/suites');
  const suiteDirs = fs.readdirSync(suitesDir).filter((d) => d.startsWith('suite'));
  const cache = new Map<string, string>();
  const readSuite = (suiteId: string) => {
    const prefix = suiteId.replace('suite-', 'suite');
    if (cache.has(prefix)) return cache.get(prefix)!;
    const matchDir = suiteDirs.find((d) => d.startsWith(`${prefix}-`));
    assert.ok(matchDir, `Missing suite folder for ${suiteId}`);
    const fullDir = path.join(suitesDir, matchDir);
    const combined = fs
      .readdirSync(fullDir)
      .filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'))
      .map((f) => fs.readFileSync(path.join(fullDir, f), 'utf8'))
      .join('\n');
    cache.set(prefix, combined);
    return combined;
  };

  for (const t of TOOLS_BATCH_03) {
    const code = readSuite(t.suiteId);
    assert.ok(code.includes(`'${t.componentKey}'`), `Missing routing key ${t.componentKey} in ${t.suiteId}`);
  }
});

test('Batch 03 Search queries resolve tools 201..300 cleanly', () => {
  const r201 = searchTools({query: '#201'});
  assert.equal(r201[0]?.batchNumber, '201');

  const r300 = searchTools({query: '300'});
  assert.ok(r300.some((t) => t.batchNumber === '300'));

  const rGst = searchTools({query: 'gst calculator'});
  assert.ok(rGst.some((t) => t.id === 'b3-gst-calc'));

  const rSearchPdf = searchTools({query: 'searchable pdf'});
  assert.ok(rSearchPdf.some((t) => t.id === 'b3-searchable-pdf'));
});

test('Suite 08 Camera/QR/OCR Engines: QR payloads, contrast, barcodes, card/receipt parsers, deskew, homography & searchable PDF', async () => {
  const lowC = calcQrContrast('#777777', '#888888');
  assert.ok(lowC.ratio < 3 && lowC.lowContrastWarning);
  const invC = calcQrContrast('#ffffff', '#0f172a');
  assert.equal(invC.invertedRisk, true);

  const wifi = buildWifiQrPayload({ssid: 'My;Net', auth: 'WPA', password: 'sec:ret', hidden: true});
  assert.equal(wifi.ok, true);
  if (wifi.ok) assert.equal(wifi.payload, 'WIFI:T:WPA;S:My\\;Net;P:sec\\:ret;H:true;;');
  assert.equal(buildWifiQrPayload({ssid: 'Open', auth: 'WPA', password: ''}).ok, false);

  const vc = buildVCard30({name: 'Ada Lovelace', org: 'Analytical Engines', email: 'ada@example.com', phone: '+44123456789'});
  assert.equal(vc.ok, true);
  if (vc.ok) {
    assert.ok(vc.vcard.includes('BEGIN:VCARD'));
    assert.ok(vc.vcard.includes('VERSION:3.0'));
    assert.ok(vc.vcard.includes('FN:Ada Lovelace'));
  }

  const mailto = buildMailtoQrPayload({to: 'hi@example.com', subject: 'Hello World'});
  assert.equal(mailto.ok && mailto.payload === 'mailto:hi@example.com?subject=Hello%20World', true);
  assert.equal(buildTelQrPayload('+1 (555) 123-4567').ok, true);
  assert.equal(buildGeoQrPayload({lat: '37.7749', lon: '-122.4194', label: 'SF'}).ok, true);
  assert.equal(buildGeoQrPayload({lat: '95', lon: '0'}).ok, false);
  assert.equal(buildUrlQrPayload('javascript:alert(1)').ok, false);
  assert.equal(buildUrlQrPayload('https://example.com/path').ok, true);

  const valBad = validateQrPayload('javascript:alert(1)');
  assert.equal(valBad.validSyntax, false);
  assert.ok(valBad.warnings.length > 0);
  const valWifi = validateQrPayload('WIFI:T:WPA;S:Home;P:pass123;;');
  assert.equal(valWifi.category, 'Wi-Fi');
  assert.equal(valWifi.validSyntax, true);

  assert.equal(computeGs1CheckDigit('400638133393'), 1);
  const ean = validateAndNormalizeBarcode('EAN13', '400638133393');
  assert.equal(ean.ok && ean.normalized === '4006381333931', true);
  assert.equal(validateAndNormalizeBarcode('EAN13', '4006381333939').ok, false);
  assert.equal(validateAndNormalizeBarcode('EAN8', '1234567').ok, true);
  assert.equal(validateAndNormalizeBarcode('UPC', '03600029145').ok, true);
  assert.equal(validateAndNormalizeBarcode('ITF', '12345').ok, false);
  assert.equal(validateAndNormalizeBarcode('ITF', '123456').ok, true);
  assert.equal(validateAndNormalizeBarcode('CODE39', 'ABC-123').ok, true);
  assert.equal(validateAndNormalizeBarcode('CODE128', 'HELLO-128').ok, true);

  const card = parseBusinessCardText('Jane Smith\nSenior Director\nAcme Corp\njane@acme.io\n+1 555 222 3344\nhttps://acme.io');
  assert.equal(card.name, 'Jane Smith');
  assert.equal(card.email, 'jane@acme.io');
  assert.equal(card.title, 'Senior Director');

  const receipt = parseReceiptText('Fresh Market\n2026-10-12\nApples 2x 3.50\nBread 2.25\nTax 0.45\nTotal 6.20');
  assert.equal(receipt.merchant, 'Fresh Market');
  assert.equal(receipt.date, '2026-10-12');
  assert.equal(receipt.items.length, 2);
  assert.equal(receipt.tax, '0.45');
  assert.equal(receipt.total, '6.20');

  // Skew estimator on flat horizontal lines vs tilted
  const w = 100, h = 100;
  const luma = new Uint8Array(w * h).fill(255);
  for (let x = 10; x < 90; x++) {
    luma[30 * w + x] = 0;
    luma[60 * w + x] = 0;
  }
  const skew = estimateSkewAngleDeg(luma, w, h);
  assert.equal(Math.abs(skew) <= 1.0, true);

  // Homography identity & warp
  const H = computeInverseHomography([{x: 0, y: 0}, {x: 10, y: 0}, {x: 10, y: 10}, {x: 0, y: 10}], 10, 10);
  assert.equal(H.length, 9);
  const srcRgba = new Uint8ClampedArray(10 * 10 * 4).fill(200);
  const warped = warpPerspectiveRgba(srcRgba, 10, 10, [{x: 0, y: 0}, {x: 9, y: 0}, {x: 9, y: 9}, {x: 0, y: 9}], 8, 8, false);
  assert.equal(warped.length, 8 * 8 * 4);

  // Searchable PDF invisible text layer verified via pdfjs-dist
  // Minimal 1x1 white PNG
  const png1x1 = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
    'base64'
  );
  const pdfBytes = await buildSearchablePdfFromOcrPages([
    {
      imageBytes: new Uint8Array(png1x1),
      mimeType: 'image/png',
      widthPx: 200,
      heightPx: 200,
      words: [
        {text: 'INVOICE', confidence: 95, bbox: {x0: 10, y0: 10, x1: 80, y1: 30}},
        {text: '2026', confidence: 96, bbox: {x0: 90, y0: 10, x1: 140, y1: 30}},
      ],
    },
  ]);
  const task = pdfjsLib.getDocument({data: pdfBytes.slice(), verbosity: 0});
  const doc = await task.promise;
  assert.equal(doc.numPages, 1);
  const p1 = await doc.getPage(1);
  const content = await p1.getTextContent();
  const txt = content.items.map((it) => ('str' in it ? it.str : '')).join(' ');
  assert.ok(txt.includes('INVOICE'));
  assert.ok(txt.includes('2026'));
  await task.destroy();
});

test('Suite 09 Developer Workshop Engines: JSON, CSV, XML, HTML, CSS, JS, SQL, Regex, UUID v4/v7, Cron & Color', () => {
  const jOk = validateAndFormatJson('{"a":1,"b":[2,3]}', 2);
  assert.equal(jOk.valid, true);
  assert.equal(jOk.minified, '{"a":1,"b":[2,3]}');
  const jBad = validateAndFormatJson('{\n  "a": \n}', 2);
  assert.equal(jBad.valid, false);
  assert.ok(jBad.error.length > 0);

  const jCsv = jsonArrayToCsv('[{"name":"Alice, B","meta":{"tier":1}}]', {flattenNested: true});
  assert.equal(jCsv.ok, true);
  if (jCsv.ok) {
    assert.equal(jCsv.hasNestedWarning, true);
    assert.ok(jCsv.csv.includes('"Alice, B"'));
    assert.ok(jCsv.csv.includes('meta.tier'));
  }

  const cJson = csvToJson('name;age;active\n"Bob; Jr";42;true', {delimiter: ';', hasHeader: true, typedValues: true});
  assert.equal(cJson.ok, true);
  if (cJson.ok) {
    const first = cJson.rows[0] as Record<string, unknown>;
    assert.equal(first.name, 'Bob; Jr');
    assert.equal(first.age, 42);
    assert.equal(first.active, true);
  }
  assert.equal(csvToJson('a,"unclosed').ok, false);

  const xmlOk = formatXmlSafe('<root><item>hi</item></root>', 'pretty', 2);
  assert.equal(xmlOk.ok, true);
  assert.equal(formatXmlSafe('<root><item></wrong></root>').ok, false);

  assert.ok(formatHtmlSafe('<div><span>hi</span></div>', 'pretty', 2).includes('\n'));
  assert.equal(formatCssSafe('body { color: red; }', 'minify'), 'body{color:red}');

  const jsOk = formatJsSafe('const x = 1; if (x) { console.log("ok"); }');
  assert.equal(jsOk.ok, true);
  const jsBad = formatJsSafe('function broken( { return 1;');
  assert.equal(jsBad.ok, false);
  assert.ok(jsBad.balanceWarning);

  const sql = formatSqlSafe("select id, 'select from here' as note from users where id = 1", true);
  assert.ok(sql.includes('SELECT'));
  assert.ok(sql.includes("'select from here'"));

  const rx = evaluateRegexSafe('(?<word>\\w+)-(\\d+)', 'g', 'foo-12 bar-34', '$1:$2');
  assert.equal(rx.valid, true);
  assert.equal(rx.matches.length, 2);
  assert.equal(rx.matches[0].namedGroups?.word, 'foo');
  assert.equal(rx.replacedText, 'foo:12 bar:34');
  assert.ok(evaluateRegexSafe('(a+)+', 'g', 'aaa').warning);

  const exp = explainRegexTokens('^\\d{2,4}$');
  assert.ok(exp.tokens.some((t) => t.token === '^') && exp.tokens.some((t) => t.token === '\\d'));

  const u4a = generateUuidV4();
  const u4b = generateUuidV4();
  assert.notEqual(u4a, u4b);
  assert.match(u4a, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

  const u7a = generateUuidV7(1700000000000);
  const u7b = generateUuidV7(1700000005000);
  assert.match(u7a, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(u7b > u7a);

  assert.equal(explainCronExpression('*/15 * * * *', '5-posix').ok, true);
  assert.equal(explainCronExpression('0 */5 * * * *', '6-seconds').ok, true);
  assert.equal(explainCronExpression('* * *', '5-posix').ok, false);

  const col = parseAndConvertColor('#ff0000');
  assert.ok(col && col.rgb === 'rgb(255, 0, 0)' && col.hsl === 'hsl(0, 100%, 50%)');
  const fromHsl = parseAndConvertColor('hsl(240, 100%, 50%)');
  assert.ok(fromHsl && fromHsl.hex === '#0000ff');
});

test('Suite 10 Security & Privacy Engines: CSPRNG, strength, AES-GCM text & .eenc2 files, redaction, URL safety, magic bytes & randomness', async () => {
  const weak = estimatePasswordStrength('password1234');
  assert.ok(weak.warnings.length >= 2 && weak.score <= 2);
  const strong = estimatePasswordStrength('K9#vQ2!mLp7$zX4@wR8&');
  assert.equal(strong.score, 4);

  const secPw = generateSecurePassword({length: 24, excludeChars: '0O'});
  assert.equal(secPw.length, 24);
  assert.equal(/[0O]/.test(secPw), false);

  const pp = generatePassphrase({wordCount: 5, separator: '-', capitalize: false, addNumber: false});
  assert.equal(pp.phrase.split('-').length, 5);
  assert.equal(generateRandomToken({byteLength: 16, format: 'hex'}).length, 32);
  assert.equal(generateEncryptionKey(256).hex.length, 64);

  // Text AES-256-GCM envelope round-trip + tamper/wrong password rejections
  const enc = await encryptTextEnvelope('Top secret note!', 'correct-horse-battery');
  const dec = await decryptTextEnvelope(enc, 'correct-horse-battery');
  assert.equal(dec, 'Top secret note!');
  await assert.rejects(() => decryptTextEnvelope(enc, 'wrong-passphrase'));
  const obj = JSON.parse(enc);
  obj.ct = obj.ct.slice(0, -4) + 'AAAA';
  await assert.rejects(() => decryptTextEnvelope(JSON.stringify(obj), 'correct-horse-battery'));

  // File .eenc2 binary envelope round-trip
  const origBytes = new Uint8Array([1, 2, 3, 4, 5, 99, 100]);
  const eenc2 = await encryptFileEnvelopeV2(origBytes, 'file-secret', {name: 'hello.txt', mime: 'text/plain'});
  assert.equal(String.fromCharCode(...eenc2.slice(0, 4)), 'ENC2');
  const decFile = await decryptFileEnvelope(eenc2, 'file-secret');
  assert.equal(decFile.originalName, 'hello.txt');
  assert.deepEqual(decFile.bytes, origBytes);
  await assert.rejects(() => decryptFileEnvelope(eenc2, 'bad-pass'));

  // Luhn + PII redactor
  assert.equal(luhnCheck('4532 0151 1283 0366'), true);
  assert.equal(luhnCheck('4532 0151 1283 0367'), false);
  const red = redactSensitiveText(
    'Email a@b.co phone +1-555-123-4567 ip 10.0.0.1 card 4532 0151 1283 0366 secret ACCT-99',
    {emails: true, phones: true, cards: true, ips: true, customPattern: 'ACCT-99', maskStyle: 'label'}
  );
  assert.equal(red.counts.emails, 1);
  assert.equal(red.counts.phones, 1);
  assert.equal(red.counts.ips, 1);
  assert.equal(red.counts.cards, 1);
  assert.equal(red.counts.custom, 1);

  // Metadata privacy checker on PDF with Author set
  const pdf = await PDFDocument.create();
  pdf.addPage();
  pdf.setAuthor('Alice Workstation');
  const metaPdf = await inspectFilePrivacyMetadata(new Uint8Array(await pdf.save()), 'doc.pdf');
  assert.equal(metaPdf.supported, true);
  assert.ok(metaPdf.entries.some((e) => e.key === 'PDF Author' && e.value === 'Alice Workstation'));

  // Tracking cleaner & URL safety (Punycode Cyrillic 'а' in xn--pple-43d.com)
  const tr = inspectAndCleanTrackingUrl('https://shop.example.com/p?id=7&utm_source=x&fbclid=y');
  assert.equal(tr.ok && tr.cleanedUrl === 'https://shop.example.com/p?id=7', true);

  const safe = analyzeUrlSafetyLocal('https://xn--pple-43d.com/login');
  assert.equal(safe.validSyntax, true);
  assert.ok(safe.decodedHostname.includes('pple'));
  assert.ok(safe.findings.some((f) => f.severity === 'high' && f.message.includes('HOMOGLYPH')));
  assert.equal(analyzeUrlSafetyLocal('javascript:alert(1)').validSyntax, false);

  // Magic bytes mismatch
  const sig = inspectMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), 'fake.png');
  assert.equal(sig.extensionMismatch, true);

  // Randomness tester
  const zeros = analyzeRandomness(new Uint8Array(300).fill(0));
  assert.equal(zeros.shannonEntropyBitsPerByte, 0);
  const rnd = analyzeRandomness(crypto.getRandomValues(new Uint8Array(512)));
  assert.ok(rnd.shannonEntropyBitsPerByte > 7.0);

  // Headers & PEM
  const hdr = evaluateSecurityHeaders({'Strict-Transport-Security': 'max-age=31536000'});
  assert.equal(hdr.find((h) => h.header.includes('HSTS'))?.present, true);
  assert.equal(hdr.find((h) => h.header.includes('CSP'))?.present, false);
  const pemBad = await parsePemCertificateInfo('not a pem');
  assert.equal(pemBad.ok, false);
});

test('Suite 11 Finance & Planning Engines: Decimal.js precision, edge cases & validation', () => {
  const si = calcSimpleInterest({principal: '10000', annualRatePct: '5', duration: '2', unit: 'years'});
  assert.equal(si.interest, '1000.00');
  assert.equal(si.totalAmount, '11000.00');
  assert.throws(() => calcSimpleInterest({principal: '-100', annualRatePct: '5', duration: '1', unit: 'years'}));

  const ci = calcCompoundInterest({principal: '1000', annualRatePct: '12', years: '1', frequency: 'monthly'});
  assert.equal(ci.finalAmount, '1126.83');

  const emiZero = calcLoanEmi({principal: '12000', annualRatePct: '0', months: '12'});
  assert.equal(emiZero.emi, '1000.00');
  assert.equal(emiZero.totalInterest, '0.00');
  assert.equal(calcLoanEmi({principal: '0', annualRatePct: '8', months: '12'}).emi, '0.00');

  const sched = buildRepaymentSchedule({principal: '10000', annualRatePct: '6', years: '2', frequency: 'monthly'});
  assert.equal(sched.rows.length, 24);
  assert.equal(sched.rows[23].balance, '0.00');

  const aff = calcLoanAffordability({monthlyIncome: '6000', monthlyObligations: '500', maxDtiPct: '36', annualRatePct: '6', tenureYears: '30'});
  assert.equal(aff.maxMonthlyEmi, '1660.00');
  assert.equal(aff.affordabilityStatus, 'Within Limit');

  const affProposedOk = calcLoanAffordability({
    monthlyIncome: '10000',
    monthlyObligations: '1000',
    maxDtiPct: '40',
    annualRatePct: '7',
    tenureYears: '20',
    proposedMonthlyEmi: '2000',
    affordabilityThresholdPct: '25',
  });
  assert.equal(affProposedOk.emiToIncomePct, '20.0');
  assert.equal(affProposedOk.remainingMonthlyIncome, '7000.00');
  assert.equal(affProposedOk.affordabilityStatus, 'Within Limit');

  const affProposedOver = calcLoanAffordability({
    monthlyIncome: '10000',
    monthlyObligations: '1000',
    maxDtiPct: '40',
    annualRatePct: '7',
    tenureYears: '20',
    proposedMonthlyEmi: '3500',
    affordabilityThresholdPct: '30',
  });
  assert.equal(affProposedOver.emiToIncomePct, '35.0');
  assert.equal(affProposedOver.remainingMonthlyIncome, '5500.00');
  assert.equal(affProposedOver.affordabilityStatus, 'Over Limit');

  const mort = calcMortgage({homePrice: '400000', downPayment: '80000', annualRatePct: '6', years: '30', annualPropertyTax: '3600', annualInsurance: '1200', monthlyHoa: '100'});
  assert.equal(mort.loanAmount, '320000.00');
  assert.equal(mort.monthlyTaxInsHoa, '500.00');

  assert.equal(calcDownPayment('500000', '20').downAmount, '100000.00');
  const sgUnreach = calcSavingsGoal({target: '10000', current: '1000', monthlyDeposit: '0', annualRatePct: '0'});
  assert.equal(sgUnreach.unreachable, true);
  assert.equal(sgUnreach.remainingAmount, '9000.00');
  const sgMet = calcSavingsGoal({target: '5000', current: '5000', monthlyDeposit: '100', annualRatePct: '5'});
  assert.equal(sgMet.monthsNeeded, 0);
  assert.equal(sgMet.remainingAmount, '0.00');

  const rd = calcRecurringDeposit({depositAmount: '100', annualRatePct: '0', months: '12', frequency: 'monthly'});
  assert.equal(rd.maturityValue, '1200.00');

  const sip = calcSipReturn({monthlyInvestment: '100', annualReturnPct: '0', years: '2'});
  assert.equal(sip.futureValue, '2400.00');

  const lump = calcLumpSum({initialAmount: '1000', annualReturnPct: '10', years: '2'});
  assert.equal(lump.futureValue, '1210.00');

  const inf = calcInflation({amount: '1000', annualInflationPct: '10', years: '1'});
  assert.equal(inf.futureEquivalentCost, '1100.00');

  assert.equal(convertCurrencyAmount('100', 1, 0.92), '92.00');
  assert.equal(calcDiscount('200', '15').finalPrice, '170.00');

  const taxEx = calcTax('100', '18', 'exclusive');
  assert.equal(taxEx.totalAmount, '118.00');
  const taxIn = calcTax('118', '18', 'inclusive');
  assert.equal(taxIn.preTax, '100.00');
  assert.equal(taxIn.taxAmount, '18.00');

  const gstIntra = calcGst('1000', '18', 'exclusive', 'intra-state');
  assert.equal(gstIntra.cgst, '90.00');
  assert.equal(gstIntra.sgst, '90.00');
  assert.equal(gstIntra.igst, '0.00');

  const pl = calcProfitLoss('60', '100');
  assert.equal(pl.profitOrLoss, '40.00');
  assert.equal(pl.marginPct, '40.00');
  assert.equal(pl.markupPct, '66.67');

  const beBad = calcBreakEven({fixedCosts: '5000', variableCostPerUnit: '30', sellingPricePerUnit: '30'});
  assert.equal(beBad.ok, false);
  const beOk = calcBreakEven({fixedCosts: '5000', variableCostPerUnit: '10', sellingPricePerUnit: '35'});
  assert.equal(beOk.ok && beOk.breakEvenUnitsCeil === 200, true);
});

test('Backup Validation, Engineering Molar Mass, CSS 148 Named Colors & 50-Country World Dataset', () => {
  assert.equal(validateBackupPayload(null), false);
  assert.equal(validateBackupPayload({app: 'OTHER'}), false);
  assert.equal(
    validateBackupPayload({
      app: 'EVERYTHING',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      settings: {},
      favorites: [],
      recentTools: [],
      stores: {},
    }),
    true
  );

  const h2 = calculateMolarMass('H2').total;
  const o2 = calculateMolarMass('O2').total;
  const h2o = calculateMolarMass('H2O').total;
  const na2co3 = calculateMolarMass('Na2CO3').total;
  assert.ok(Math.abs(h2 - 2.016) < 0.01);
  assert.ok(Math.abs(o2 - 31.998) < 0.01);
  assert.ok(Math.abs(h2o - 18.015) < 0.01);
  assert.ok(Math.abs(na2co3 - 105.988) < 0.05);

  const webSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/suites/suite22-web/index.tsx'), 'utf8');
  const cssBlockMatch = webSrc.match(/export const CSS_COLORS[^=]*=\s*\[([\s\S]*?)\];/);
  assert.ok(cssBlockMatch, 'Missing CSS_COLORS export in suite22-web');
  const colorMatches = cssBlockMatch[1].match(/\['[A-Za-z]+',\s*'#[0-9A-Fa-f]{6}'\]/g) || [];
  assert.equal(colorMatches.length, 148, `Expected 148 CSS named colors, found ${colorMatches.length}`);

  const refSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/suites/suite28-reference/index.tsx'), 'utf8');
  const worldMatch = refSrc.match(/export const WORLD_DATA[^=]*=\s*\[([\s\S]*?)\];/);
  assert.ok(worldMatch, 'Missing WORLD_DATA export in suite28-reference');
  const countryRows = worldMatch[1].match(/^\s*\['[A-Z]{2}',/gm) || [];
  assert.equal(countryRows.length, 50, `Expected 50 countries in WORLD_DATA, found ${countryRows.length}`);
});
