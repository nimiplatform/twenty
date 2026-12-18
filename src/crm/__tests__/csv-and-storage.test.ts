import { describe, expect, it } from 'vitest';
import {
  escapeCsvCell,
  exportCompaniesCsv,
  exportOpportunitiesCsv,
  exportPeopleCsv,
  importPeopleFromCsv,
  parseCsvRows,
  parseWorkspaceBackupJson,
  serializeWorkspaceJson,
} from '../csv';
import { createStarterWorkspace } from '../starterData';

describe('CRM CSV export/import and JSON backup portability', () => {
  it('escapes RFC-4180 special CSV characters (commas, quotes, newlines)', () => {
    expect(escapeCsvCell('Plain Text')).toBe('Plain Text');
    expect(escapeCsvCell('Acme, Inc.')).toBe('"Acme, Inc."');
    expect(escapeCsvCell('VP "Platform" Eng')).toBe('"VP ""Platform"" Eng"');
    expect(escapeCsvCell('Line 1\nLine 2')).toBe('"Line 1\nLine 2"');
  });

  it('exports opportunities CSV with company names, stages, and weighted forecast values', () => {
    const workspace = createStarterWorkspace();
    const csv = exportOpportunitiesCsv(workspace);
    const rows = parseCsvRows(csv);

    expect(rows[0]).toContain('Weighted Forecast (USD)');
    expect(rows).toHaveLength(workspace.opportunities.length + 1);
    const solsticeRow = rows.find((r) => r.includes('Solstice Global RevOps Migration'));
    expect(solsticeRow).toBeDefined();
    expect(solsticeRow).toContain('Solstice FinTech');
    expect(solsticeRow).toContain('Negotiation');
    expect(solsticeRow).toContain('116000'); // 145,000 * 0.80
  });

  it('exports people and companies CSV cleanly', () => {
    const workspace = createStarterWorkspace();
    const peopleRows = parseCsvRows(exportPeopleCsv(workspace));
    const companyRows = parseCsvRows(exportCompaniesCsv(workspace));

    expect(peopleRows).toHaveLength(workspace.people.length + 1);
    expect(companyRows).toHaveLength(workspace.companies.length + 1);
  });

  it('imports contacts from CSV, reusing existing companies and creating missing ones', () => {
    const workspace = createStarterWorkspace();
    const csv = [
      'First Name,Last Name,Email,Job Title,Company,City,Tags',
      'Elena,Park,elena.park@nimbus.ai,"VP, Engineering",Nimbus Robotics,San Jose,"Champion; Executive"',
      'Sam,Chen,sam.chen@northstar.io,Product Manager,Northstar Cloud,San Francisco,Evaluator',
    ].join('\n');

    const result = importPeopleFromCsv(workspace, csv, '2026-12-18T15:00:00.000Z');

    expect(result.importedPeople).toBe(2);
    expect(result.createdCompanies).toBe(1);
    expect(result.workspace.people).toHaveLength(workspace.people.length + 2);
    expect(result.workspace.companies).toHaveLength(workspace.companies.length + 1);

    const elena = result.workspace.people.find((p) => p.email === 'elena.park@nimbus.ai');
    expect(elena?.jobTitle).toBe('VP, Engineering');
    expect(elena?.tags).toEqual(['Champion', 'Executive']);
    const nimbus = result.workspace.companies.find((c) => c.name === 'Nimbus Robotics');
    expect(nimbus?.domain).toBe('nimbus.ai');
    expect(elena?.companyId).toBe(nimbus?.id);

    const sam = result.workspace.people.find((p) => p.email === 'sam.chen@northstar.io');
    expect(sam?.companyId).toBe('cmp_northstar');
  });

  it('round-trips JSON workspace backups and rejects malformed JSON payloads', () => {
    const workspace = createStarterWorkspace();
    const serialized = serializeWorkspaceJson(workspace);
    const restored = parseWorkspaceBackupJson(serialized);

    expect(restored.companies).toHaveLength(workspace.companies.length);
    expect(restored.opportunities).toHaveLength(workspace.opportunities.length);

    expect(() => parseWorkspaceBackupJson('{invalid json')).toThrow(/Invalid JSON/i);
    expect(() => parseWorkspaceBackupJson(JSON.stringify({ hello: 'world' }))).toThrow(
      /missing required Twenty CRM collections/i,
    );
  });
});
