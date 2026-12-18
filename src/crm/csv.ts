import {
  computeWeightedOpportunityValue,
  getOpportunityProbability,
  getPersonFullName,
} from './metrics';
import { isValidWorkspace } from './storage';
import {
  createCrmId,
  STAGE_MAP,
  type Company,
  type Person,
  type TwentyWorkspace,
} from './types';

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\r\n');
}

export function exportPeopleCsv(workspace: TwentyWorkspace): string {
  const companyById = new Map(workspace.companies.map((c) => [c.id, c]));
  const headers = [
    'ID',
    'First Name',
    'Last Name',
    'Email',
    'Phone',
    'Job Title',
    'Company',
    'City',
    'Tags',
  ];
  const rows = workspace.people.map((person) => [
    person.id,
    person.firstName,
    person.lastName,
    person.email,
    person.phone,
    person.jobTitle,
    person.companyId ? (companyById.get(person.companyId)?.name ?? '') : '',
    person.city,
    person.tags.join('; '),
  ]);
  return toCsv(headers, rows);
}

export function exportCompaniesCsv(workspace: TwentyWorkspace): string {
  const headers = [
    'ID',
    'Name',
    'Domain',
    'ARR (USD)',
    'Employees',
    'City',
    'Industry',
    'ICP',
    'Contacts',
    'Open Deals',
  ];
  const rows = workspace.companies.map((company) => {
    const contactCount = workspace.people.filter((p) => p.companyId === company.id).length;
    const openDeals = workspace.opportunities.filter(
      (o) => o.companyId === company.id && STAGE_MAP[o.stage].isOpen,
    ).length;
    return [
      company.id,
      company.name,
      company.domain,
      company.arr,
      company.employees,
      company.city,
      company.industry,
      company.icp ? 'Yes' : 'No',
      contactCount,
      openDeals,
    ];
  });
  return toCsv(headers, rows);
}

export function exportOpportunitiesCsv(workspace: TwentyWorkspace): string {
  const companyById = new Map(workspace.companies.map((c) => [c.id, c]));
  const personById = new Map(workspace.people.map((p) => [p.id, p]));
  const headers = [
    'ID',
    'Opportunity',
    'Company',
    'Point of Contact',
    'Stage',
    'Amount (USD)',
    'Probability (%)',
    'Weighted Forecast (USD)',
    'Close Date',
    'Owner',
    'Next Step',
  ];
  const rows = workspace.opportunities.map((opp) => {
    const company = opp.companyId ? companyById.get(opp.companyId) : undefined;
    const contact = opp.pointOfContactId ? personById.get(opp.pointOfContactId) : undefined;
    return [
      opp.id,
      opp.name,
      company?.name ?? '',
      contact ? getPersonFullName(contact) : '',
      STAGE_MAP[opp.stage].label,
      opp.amount,
      Math.round(getOpportunityProbability(opp) * 100),
      computeWeightedOpportunityValue(opp),
      opp.closeDate,
      opp.owner,
      opp.nextStep,
    ];
  });
  return toCsv(headers, rows);
}

/**
 * RFC-4180 compliant CSV parser supporting quoted fields, embedded commas,
 * escaped double quotes (""), and CRLF/LF newlines.
 */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const normalized = csvText.replace(/^\uFEFF/, '');
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function headerKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function importPeopleFromCsv(
  workspace: TwentyWorkspace,
  csvText: string,
  nowIso: string = new Date().toISOString(),
): {
  readonly workspace: TwentyWorkspace;
  readonly importedPeople: number;
  readonly createdCompanies: number;
} {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return { workspace, importedPeople: 0, createdCompanies: 0 };
  }

  const headers = rows[0].map(headerKey);
  const idx = (candidates: readonly string[]) =>
    headers.findIndex((h) => candidates.includes(h));

  const firstIdx = idx(['firstname', 'first', 'givenname']);
  const lastIdx = idx(['lastname', 'last', 'surname', 'familyname']);
  const nameIdx = idx(['name', 'fullname', 'contact']);
  const emailIdx = idx(['email', 'emailaddress', 'mail']);
  const phoneIdx = idx(['phone', 'phonenumber', 'mobile']);
  const titleIdx = idx(['jobtitle', 'role', 'title', 'position']);
  const cityIdx = idx(['city', 'location']);
  const companyIdx = idx(['company', 'account', 'organization']);
  const tagsIdx = idx(['tags', 'labels']);

  const companies = [...workspace.companies];
  const people = [...workspace.people];
  let importedPeople = 0;
  let createdCompanies = 0;

  for (const dataRow of rows.slice(1)) {
    let firstName = firstIdx >= 0 ? (dataRow[firstIdx] ?? '').trim() : '';
    let lastName = lastIdx >= 0 ? (dataRow[lastIdx] ?? '').trim() : '';
    if (!firstName && nameIdx >= 0) {
      const full = (dataRow[nameIdx] ?? '').trim();
      const parts = full.split(/\s+/);
      firstName = parts[0] ?? '';
      lastName = parts.slice(1).join(' ');
    }
    const email = emailIdx >= 0 ? (dataRow[emailIdx] ?? '').trim() : '';
    if (!firstName && !email) continue;

    let companyId: string | null = null;
    const companyName = companyIdx >= 0 ? (dataRow[companyIdx] ?? '').trim() : '';
    if (companyName) {
      const existing = companies.find(
        (c) => c.name.toLowerCase() === companyName.toLowerCase(),
      );
      if (existing) {
        companyId = existing.id;
      } else {
        const domainFromEmail = email.includes('@') ? email.split('@')[1].toLowerCase() : '';
        const newCompany: Company = {
          id: createCrmId('cmp'),
          name: companyName,
          domain: domainFromEmail,
          arr: 0,
          employees: 0,
          city: cityIdx >= 0 ? (dataRow[cityIdx] ?? '').trim() : '',
          industry: 'Software',
          icp: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        companies.push(newCompany);
        companyId = newCompany.id;
        createdCompanies += 1;
      }
    }

    const rawTags = tagsIdx >= 0 ? (dataRow[tagsIdx] ?? '') : '';
    const tags = rawTags
      .split(/[;|]/)
      .map((t) => t.trim())
      .filter(Boolean);

    const person: Person = {
      id: createCrmId('per'),
      firstName: firstName || email.split('@')[0] || 'Contact',
      lastName,
      email,
      phone: phoneIdx >= 0 ? (dataRow[phoneIdx] ?? '').trim() : '',
      jobTitle: titleIdx >= 0 ? (dataRow[titleIdx] ?? '').trim() : '',
      city: cityIdx >= 0 ? (dataRow[cityIdx] ?? '').trim() : '',
      companyId,
      tags,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    people.unshift(person);
    importedPeople += 1;
  }

  return {
    workspace: {
      ...workspace,
      companies,
      people,
      updatedAt: nowIso,
    },
    importedPeople,
    createdCompanies,
  };
}

export function serializeWorkspaceJson(workspace: TwentyWorkspace): string {
  return JSON.stringify(workspace, null, 2);
}

export function parseWorkspaceBackupJson(rawJson: string): TwentyWorkspace {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson) as unknown;
  } catch {
    throw new Error('Invalid JSON file. Please choose a Twenty backup JSON file.');
  }
  if (!isValidWorkspace(parsed)) {
    throw new Error(
      'Backup JSON is missing required Twenty CRM collections (companies, people, opportunities, tasks, notes).',
    );
  }
  return parsed;
}
