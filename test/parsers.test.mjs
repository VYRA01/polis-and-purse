import test from 'node:test'; import assert from 'node:assert/strict';
import { parseFeed, tagCountries, topics, cluster } from '../collect/news.mjs'; import { jsonStat } from '../collect/markets.mjs'; import { parseElections, parseLeaders } from '../collect/politics.mjs'; import { csv } from '../collect/lib.mjs';
test('feeds: tags are removed and unsafe links refused', () => {
  const x = parseFeed('<rss><item><title><![CDATA[A &amp; B <script>x</script>]]></title><link>https://a.b/c</link><pubDate>Wed, 30 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Bad</title><link>javascript:alert(1)</link></item></rss>');
  assert.equal(x.length, 1); assert.ok(!x[0].title.includes('<')); assert.equal(x[0].t, '2026-12-30T10:00:00.000Z');
});
test('country tags avoid look-alikes', () => {
  assert.deepEqual(tagCountries('Michael Jordan visits Papua New Guinea').sort(), ['PNG']);
  assert.ok(!tagCountries('Nigeria votes').includes('NER')); assert.ok(!tagCountries('Georgia governor signs law').includes('GEO')); assert.ok(tagCountries('Poland and Germany agree').length === 2);
  assert.ok(!tagCountries('South Korea holds vote').includes('PRK')); assert.ok(!tagCountries('Tell us more').includes('USA'));
});
test('topics', () => { assert.deepEqual(topics('Cricket world cup final', '', ''), []); assert.ok(topics('Central bank raises interest rates', '', '').includes('economy')); });
test('the same story from two newsrooms is grouped, different ones are not', () => {
  const t = new Date().toISOString(), g = cluster([{ title: 'Spain parliament rejects budget plan', t }, { title: 'Spanish budget plan rejected by Spain parliament', t }, { title: 'Japan opens new nuclear reactor', t }]); assert.equal(g.length, 2);
});
test('Eurostat cube', () => { const j = { id: ['unit', 'geo', 'time'], size: [1, 2, 2], value: { 0: 1, 1: 2, 3: 4 }, dimension: { geo: { category: { index: { DE: 0, PL: 1 } } }, time: { category: { index: { '2026-01': 0, '2026-02': 1 } } } } }; assert.deepEqual(jsonStat(j), { DE: [['2026-01', 1], ['2026-02', 2]], PL: [['2026-02', 4]] }); });
test('election calendar', () => { const e = parseElections("==March==\n* 7 March: [[Elections in Estonia|Estonia]], [[2027 Estonian election|Parliament]]<ref>{{cite web|url=https://x.y/z |title=t}}</ref>\n* 28 March:\n** [[Elections in Chad|Chad]], [[C|President]]\n==See also==\n* [[Other]]", 2027); assert.equal(e.length, 2); assert.deepEqual([e[0].date, e[0].iso, e[0].what, e[0].ref], ['2027-03-07', 'EST', 'Parliament', 'https://x.y/z']); assert.equal(e[1].date, '2027-03-28'); });
test('leaders', () => { const l = parseLeaders('\n|-\n!scope="row" |{{flag|Poland}}\n|[[President of Poland|President]] – [[A B]]\n|{{success |align=left |[[Prime Minister of Poland|Prime Minister]] – [[C D]]}}'); assert.deepEqual(l.POL.map(p => [p.role, p.name, p.runs]), [['President', 'A B', false], ['Prime Minister', 'C D', true]]); });
test('csv with quotes', () => assert.deepEqual(csv('a,b\n"x, ""y""",2\n'), [{ a: 'x, "y"', b: '2' }]));
