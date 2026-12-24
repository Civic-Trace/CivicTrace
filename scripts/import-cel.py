"""Read the Center for Effective Lawmaking's files into one local file, keyed by Bioguide ID. Nothing here is committed.

The Center (thelawmakers.org; Volden and Wiseman) says its content "may not be reproduced, modified, or used without
CEL's express written permission", and this repository is public. So the files it sends, and everything this script
makes from them, stay on your computer in .local/cel/ (git ignores .local/). Nothing reads the output yet: no grade, page
or public file uses it until the Center says yes in writing and the formula is approved (Scores/03_PRODUCTIVITY.md).

Put the files it sent in .local/cel/ (or pass their paths):
    CELHouse93to118-REVISED-06.26.2025.xlsx       House, one row per member per Congress (LES Classic, LES 2.0, benchmarks)
    CELSenate93to118.xls                          Senate, the same
    AllIssuesILESClassic93to118HouseShortClean.dta / ...Senate...   bills and score by 21 issue areas (carry Bioguide IDs)
    SLES_individual_through_2018.dta, sles_all_50_states_202609.dta  state legislators, one row per term (optional)

    python3 -m venv .local/cel/venv
    .local/cel/venv/bin/pip install pandas openpyxl xlrd pyreadstat
    .local/cel/venv/bin/python scripts/import-cel.py                      # writes .local/cel/cel-scores.json
    .local/cel/venv/bin/python scripts/import-cel.py --states             # also .local/cel/state-scores.json
    python3 scripts/import-cel.py --self-test                              # checks the joins on made-up rows, no files

The House and Senate score files carry ICPSR numbers, not Bioguide IDs, so each row is joined to Voteview's member list
(https://voteview.com/data, free) on Congress, chamber and ICPSR number. A row with no match there is paired with the one
Bioguide ID in the issue-area file that nobody else claimed that Congress and chamber, and only when there is exactly
one of each; any other row is left out and counted, never guessed (the delegates have no Voteview match, for one).
Output: {about, built, congresses, members: {bioguide: {congress: {chamber, name, state, les1, les2, bench2, ratio2,
rating2, ratio1, bench1, bills, law, issues: {issue: {bills, aic, abc, pass, law, iles}}}}}}. ratio2 is LES 2.0 divided
by its benchmark (1.0 = the score expected of someone with their seniority, party status and chairs).
"""
import argparse
import datetime
import json
import pathlib
import re
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIR = ROOT / '.local' / 'cel'
VOTEVIEW = 'https://voteview.com/static/data/out/members/HSall_members.csv'
FIRST_CONGRESS = 115


def pick(columns, pattern, exact=False):
    """The one column whose name is `pattern` (exact) or matches it; anything but one is an error, not a guess."""
    found = [c for c in columns if (c == pattern if exact else re.search(pattern, c))]
    if len(found) != 1:
        raise SystemExit(f'Expected one column for {pattern!r}, found {found}. The Center may have changed its file layout.')
    return found[0]


def number(v):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return None if f != f else f


def join_bioguide(rows, voteview, issue_ids):
    """rows: dicts with chamber, congress, icpsr. voteview: {(chamber, congress, icpsr): bioguide}. issue_ids: {(chamber,
    congress): set of Bioguide IDs in the issue-area file}. Sets row['bioguide']; returns the rows with none."""
    # Someone who switched parties has one ICPSR number in the Center's files and another in Voteview's later Congresses
    # (Van Drew: 21980, then 91980), so a row with no match that Congress is tried on the same number in any Congress.
    by_number = {}
    for (chamber, _, icpsr), b in voteview.items():
        by_number.setdefault((chamber, icpsr), set()).add(b)
    left = []
    for r in rows:
        r['bioguide'] = voteview.get((r['chamber'], r['congress'], r['icpsr']))
        if not r['bioguide']:
            same = by_number.get((r['chamber'], r['icpsr']), set())
            r['bioguide'] = next(iter(same)) if len(same) == 1 else None
        if not r['bioguide']:
            left.append(r)
    claimed = {}
    for r in rows:
        if r['bioguide']:
            claimed.setdefault((r['chamber'], r['congress']), set()).add(r['bioguide'])
    by_group = {}
    for r in left:
        by_group.setdefault((r['chamber'], r['congress']), []).append(r)
    for key, group in by_group.items():
        free = sorted(issue_ids.get(key, set()) - claimed.get(key, set()))
        if len(group) == 1 and len(free) == 1:
            group[0]['bioguide'] = free[0]
    return [r for r in rows if not r['bioguide']]


def load_voteview(path):
    import pandas as pd
    p = pathlib.Path(path) if path else DIR / 'HSall_members.csv'
    if not p.exists():
        p.parent.mkdir(parents=True, exist_ok=True)
        print(f'Downloading Voteview member list to {p}')
        urllib.request.urlretrieve(VOTEVIEW, p)
    v = pd.read_csv(p, usecols=['congress', 'chamber', 'icpsr', 'bioguide_id'])
    v = v[v.chamber.isin(['House', 'Senate']) & v.bioguide_id.notna()]
    return {('H' if r.chamber == 'House' else 'S', int(r.congress), int(r.icpsr)): r.bioguide_id for r in v.itertuples()}


def read_scores(house, senate):
    import pandas as pd
    rows = []
    for chamber, path in (('H', house), ('S', senate)):
        m = pd.read_excel(path)
        c = list(m.columns)
        if chamber == 'H':
            name, state, cong, icpsr = c[1], c[5], c[3], c[2]
            les1 = pick(c, 'LES 1.0', True)
            bills = pick(c, r'^Total number of bills sponsored by this member$')
        else:
            name, state, cong, icpsr = None, c[2], 'congress number', 'icpsr number'
            les1 = pick(c, r'^LES Classic, not')
            bills = pick(c, r'^Total number of bills sponsored by this Senator$')
        law = pick(c, r'^Total bills becoming law')
        les2, bench2, ratio2 = pick(c, 'LES 2.0', True), pick(c, 'LES 2.0 Benchmarks', True), pick(c, 'LES2.0/Benchmark2.0', True)
        rating2 = pick(c, r'^1 = Below, 2 = Meets, 3 = Exceeds')
        bench1, ratio1 = pick(c, r'^Benchmark score'), pick(c, r'^LES/[bB]enchmark')
        for _, r in m.iterrows():
            nm = r[name] if name else f"{r['last name']}, {r['first name']}"
            congress = int(r[cong])
            if congress < FIRST_CONGRESS or number(r[icpsr]) is None:
                continue
            rows.append({'chamber': chamber, 'congress': congress, 'icpsr': int(r[icpsr]), 'name': str(nm), 'state': str(r[state]),
                         'les1': number(r[les1]), 'les2': number(r[les2]), 'bench2': number(r[bench2]), 'ratio2': number(r[ratio2]),
                         'rating2': number(r[rating2]), 'bench1': number(r[bench1]), 'ratio1': number(r[ratio1]),
                         'bills': number(r[bills]), 'law': number(r[law])})
    return rows


def build(args):
    d = pathlib.Path(args.dir)
    f = lambda arg, name: pathlib.Path(arg) if arg else d / name
    house, senate = f(args.house, 'CELHouse93to118-REVISED-06.26.2025.xlsx'), f(args.senate, 'CELSenate93to118.xls')
    ih, isn = f(args.issues_house, 'AllIssuesILESClassic93to118HouseShortClean.dta'), f(args.issues_senate, 'AllIssuesILESClassic93to118SenateShortClean.dta')
    for p in (house, senate, ih, isn):
        if not p.exists():
            raise SystemExit(f'Missing {p}. Put the files the Center sent in {d}/ (see the top of this script).')
    rows = read_scores(house, senate)
    per, ids = {}, {}
    for chamber, path in (('H', ih), ('S', isn)):
        o, i = read_issues_one(chamber, path)
        per.update(o)
        ids.update(i)
    lost = join_bioguide(rows, load_voteview(args.voteview), ids)
    members = {}
    for r in rows:
        if not r['bioguide']:
            continue
        rec = {k: r[k] for k in ('chamber', 'name', 'state', 'les1', 'les2', 'bench2', 'ratio2', 'rating2', 'ratio1', 'bench1', 'bills', 'law')}
        rec['issues'] = per.get((r['bioguide'], r['congress']), {})
        members.setdefault(r['bioguide'], {})[str(r['congress'])] = rec
    out = {'about': 'The Center for Effective Lawmaking (Volden and Wiseman, thelawmakers.org) scores of each member by Congress, with bills by issue area. Built by scripts/import-cel.py. KEPT ON THIS COMPUTER ONLY: the Center has not given written permission to publish or use its scores.',
           'built': datetime.date.today().isoformat(), 'congresses': sorted({r['congress'] for r in rows}), 'members': members}
    (d / 'cel-scores.json').write_text(json.dumps(out, separators=(',', ':')))
    print(f'{len(rows)} member-Congress rows ({FIRST_CONGRESS}th on), {len(members)} people with a Bioguide ID, {len(lost)} rows left out with none:')
    for r in lost:
        print(f"  {r['congress']}th {r['chamber']} {r['name']} ({r['state']})")
    print(f'Wrote {d / "cel-scores.json"}. It stays on this computer.')


def read_issues_one(chamber, path):
    import pyreadstat
    df, _ = pyreadstat.read_dta(str(path))
    issues = sorted({c[5:] for c in df.columns if c.startswith('iles_')})
    per, ids = {}, {}
    for d in df.to_dict('records'):
        congress = int(d['congress'])
        if congress < FIRST_CONGRESS:
            continue
        ids.setdefault((chamber, congress), set()).add(d['bioguide_id'])
        mine = {}
        for issue in issues:
            stages = {k: int(number(d.get(f'{issue}_all_{k2}')) or 0) for k, k2 in (('bills', 'bill'), ('aic', 'aic'), ('abc', 'abc'), ('pass', 'pass'), ('law', 'law'))}
            score = number(d.get(f'iles_{issue}')) or 0
            if stages['bills'] or score:
                mine[issue] = {**stages, 'iles': round(score, 4)}
        per[(d['bioguide_id'], congress)] = mine
    return per, ids


def build_states(args):
    """The state legislator scores since 2015, for matching candidates who sat in a state legislature."""
    import pyreadstat
    d = pathlib.Path(args.dir)
    p = pathlib.Path(args.states_file) if args.states_file else d / 'sles_all_50_states_202609-1.dta'
    if not p.exists():
        raise SystemExit(f'Missing {p}.')
    df, _ = pyreadstat.read_dta(str(p))
    df = df[df.term.str[:4].astype(int) >= 2015]
    keep = ['state', 'chamber', 'term', 'name', 'district', 'party', 'sles', 'all_bills', 'all_aic', 'all_abc', 'all_pass', 'all_law']
    rows = [{k: (None if (isinstance(v, float) and v != v) else v) for k, v in r.items()} for r in df[keep].to_dict('records')]
    (d / 'state-scores.json').write_text(json.dumps({'built': datetime.date.today().isoformat(), 'rows': rows}, separators=(',', ':'), default=str))
    print(f'Wrote {d / "state-scores.json"}: {len(rows)} state legislator terms from 2015 on. It stays on this computer.')


def self_test():
    vv = {('H', 118, 1): 'A000001', ('S', 118, 2): 'B000002'}
    rows = [{'chamber': 'H', 'congress': 118, 'icpsr': 1}, {'chamber': 'S', 'congress': 118, 'icpsr': 2},
            {'chamber': 'S', 'congress': 118, 'icpsr': 3}, {'chamber': 'H', 'congress': 118, 'icpsr': 9},
            {'chamber': 'H', 'congress': 118, 'icpsr': 8}]
    ids = {('S', 118): {'B000002', 'C000003'}, ('H', 118): {'A000001', 'D000009', 'D000008'}}
    left = join_bioguide(rows, vv, ids)
    assert rows[0]['bioguide'] == 'A000001' and rows[1]['bioguide'] == 'B000002'
    assert rows[2]['bioguide'] == 'C000003', 'one left over on each side is paired'
    assert rows[3]['bioguide'] is None and rows[4]['bioguide'] is None, 'two left over on each side is not guessed'
    assert len(left) == 2
    # a party switcher: the Center's number 5 matches Voteview in the 116th only, and is the one person with it
    sw = [{'chamber': 'H', 'congress': 118, 'icpsr': 5}]
    join_bioguide(sw, {('H', 116, 5): 'V000133', ('H', 118, 95): 'V000133'}, {})
    assert sw[0]['bioguide'] == 'V000133'
    two = [{'chamber': 'H', 'congress': 118, 'icpsr': 5}]
    join_bioguide(two, {('H', 116, 5): 'V000133', ('H', 117, 5): 'X000001'}, {})
    assert two[0]['bioguide'] is None, 'a number that is two people is not guessed'
    assert number(float('nan')) is None and number('x') is None and number('2.5') == 2.5
    try:
        pick(['a', 'ab'], '^a', False)
        raise AssertionError('two matches must stop')
    except SystemExit:
        pass
    print('Self-test passed.')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--dir', default=str(DIR))
    ap.add_argument('--house'); ap.add_argument('--senate'); ap.add_argument('--issues-house'); ap.add_argument('--issues-senate')
    ap.add_argument('--voteview'); ap.add_argument('--states', action='store_true'); ap.add_argument('--states-file')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        self_test()
    else:
        pathlib.Path(a.dir).mkdir(parents=True, exist_ok=True)
        build(a)
        if a.states:
            build_states(a)
