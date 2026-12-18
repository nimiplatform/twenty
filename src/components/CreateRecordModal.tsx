import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getPersonFullName } from '../crm/metrics';
import {
  OPPORTUNITY_STAGES,
  type Company,
  type OpportunityStage,
  type Person,
  type RecordKind,
  type TaskPriority,
} from '../crm/types';

export interface CreateRecordModalProps {
  readonly open: boolean;
  readonly kind: RecordKind;
  readonly initialStage?: OpportunityStage;
  readonly companies: readonly Company[];
  readonly people: readonly Person[];
  readonly onClose: () => void;
  readonly onCreateOpportunity: (input: {
    readonly name: string;
    readonly amount: number;
    readonly stage: OpportunityStage;
    readonly closeDate: string;
    readonly companyId: string | null;
    readonly pointOfContactId: string | null;
    readonly nextStep: string;
  }) => void;
  readonly onCreatePerson: (input: {
    readonly firstName: string;
    readonly lastName: string;
    readonly email: string;
    readonly jobTitle: string;
    readonly city: string;
    readonly companyId: string | null;
    readonly tags: readonly string[];
  }) => void;
  readonly onCreateCompany: (input: {
    readonly name: string;
    readonly domain: string;
    readonly arr: number;
    readonly employees: number;
    readonly city: string;
    readonly industry: string;
    readonly icp: boolean;
  }) => void;
  readonly onCreateTask: (input: {
    readonly title: string;
    readonly priority: TaskPriority;
    readonly dueAt: string;
    readonly companyId: string | null;
    readonly personId: string | null;
    readonly opportunityId: string | null;
  }) => void;
}

export function CreateRecordModal({
  open,
  kind,
  initialStage = 'incoming',
  companies,
  people,
  onClose,
  onCreateOpportunity,
  onCreatePerson,
  onCreateCompany,
  onCreateTask,
}: CreateRecordModalProps) {
  const defaultClose = new Date(Date.now() + 45 * 86_400_000).toISOString().slice(0, 10);
  const defaultDue = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);

  // Opportunity fields
  const [oppName, setOppName] = useState('');
  const [oppAmount, setOppAmount] = useState('35000');
  const [oppStage, setOppStage] = useState<OpportunityStage>(initialStage);
  const [oppClose, setOppClose] = useState(defaultClose);
  const [oppCompanyId, setOppCompanyId] = useState('');
  const [oppPersonId, setOppPersonId] = useState('');
  const [oppNextStep, setOppNextStep] = useState('');

  // Person fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [personCity, setPersonCity] = useState('');
  const [personCompanyId, setPersonCompanyId] = useState('');
  const [personTags, setPersonTags] = useState('');

  // Company fields
  const [companyName, setCompanyName] = useState('');
  const [domain, setDomain] = useState('');
  const [arr, setArr] = useState('120000');
  const [employees, setEmployees] = useState('50');
  const [companyCity, setCompanyCity] = useState('');
  const [industry, setIndustry] = useState('Software');
  const [icp, setIcp] = useState(true);

  // Task fields
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskDue, setTaskDue] = useState(defaultDue);
  const [taskCompanyId, setTaskCompanyId] = useState('');

  useEffect(() => {
    if (open) {
      setOppStage(initialStage);
    }
  }, [open, initialStage]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const heading =
    kind === 'opportunity'
      ? 'Create opportunity'
      : kind === 'person'
        ? 'Create person'
        : kind === 'company'
          ? 'Create company'
          : 'Create task';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === 'opportunity') {
      if (!oppName.trim()) return;
      onCreateOpportunity({
        name: oppName.trim(),
        amount: Math.max(0, Number(oppAmount) || 0),
        stage: oppStage,
        closeDate: oppClose,
        companyId: oppCompanyId || null,
        pointOfContactId: oppPersonId || null,
        nextStep: oppNextStep.trim(),
      });
      setOppName('');
      setOppNextStep('');
      onClose();
    } else if (kind === 'person') {
      if (!firstName.trim()) return;
      onCreatePerson({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        jobTitle: jobTitle.trim(),
        city: personCity.trim(),
        companyId: personCompanyId || null,
        tags: personTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setFirstName('');
      setLastName('');
      setEmail('');
      setJobTitle('');
      setPersonTags('');
      onClose();
    } else if (kind === 'company') {
      if (!companyName.trim()) return;
      onCreateCompany({
        name: companyName.trim(),
        domain: domain.trim().toLowerCase().replace(/^https?:\/\//, ''),
        arr: Math.max(0, Number(arr) || 0),
        employees: Math.max(0, Number(employees) || 0),
        city: companyCity.trim(),
        industry: industry.trim(),
        icp,
      });
      setCompanyName('');
      setDomain('');
      onClose();
    } else {
      if (!taskTitle.trim()) return;
      onCreateTask({
        title: taskTitle.trim(),
        priority: taskPriority,
        dueAt: taskDue,
        companyId: taskCompanyId || null,
        personId: null,
        opportunityId: null,
      });
      setTaskTitle('');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="twenty-create-modal-title"
        className="w-full max-w-md rounded-xl border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--t-border-light)] px-4 py-3">
          <h2 id="twenty-create-modal-title" className="text-[14px] font-semibold">
            {heading}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--t-font-tertiary)] hover:bg-[var(--t-bg-hover)] hover:text-[var(--t-font-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 p-4 text-[12px]">
          {kind === 'opportunity' && (
            <>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Opportunity Name *
                </span>
                <input
                  required
                  autoFocus
                  type="text"
                  value={oppName}
                  onChange={(e) => setOppName(e.target.value)}
                  placeholder="Acme Annual Platform Rollout"
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 focus:border-[var(--t-accent)] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Amount (USD)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={oppAmount}
                    onChange={(e) => setOppAmount(e.target.value)}
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 font-mono"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Stage
                  </span>
                  <select
                    value={oppStage}
                    onChange={(e) => setOppStage(e.target.value as OpportunityStage)}
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2"
                  >
                    {OPPORTUNITY_STAGES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Company
                  </span>
                  <select
                    value={oppCompanyId}
                    onChange={(e) => setOppCompanyId(e.target.value)}
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2"
                  >
                    <option value="">Unassigned</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Target Close Date
                  </span>
                  <input
                    type="date"
                    value={oppClose}
                    onChange={(e) => setOppClose(e.target.value)}
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 font-mono"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Point of Contact
                </span>
                <select
                  value={oppPersonId}
                  onChange={(e) => setOppPersonId(e.target.value)}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2"
                >
                  <option value="">Unassigned</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {getPersonFullName(p)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Next Step
                </span>
                <input
                  type="text"
                  value={oppNextStep}
                  onChange={(e) => setOppNextStep(e.target.value)}
                  placeholder="Schedule security review call"
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5"
                />
              </label>
            </>
          )}

          {kind === 'person' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    First Name *
                  </span>
                  <input
                    required
                    autoFocus
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Elena"
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Last Name
                  </span>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Park"
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Email
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="elena.park@nimbus.ai"
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 font-mono"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Job Title
                  </span>
                  <input
                    type="text"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="VP Engineering"
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    City
                  </span>
                  <input
                    type="text"
                    value={personCity}
                    onChange={(e) => setPersonCity(e.target.value)}
                    placeholder="San Francisco"
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Company
                </span>
                <select
                  value={personCompanyId}
                  onChange={(e) => setPersonCompanyId(e.target.value)}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2"
                >
                  <option value="">Independent</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Tags (comma-separated)
                </span>
                <input
                  type="text"
                  value={personTags}
                  onChange={(e) => setPersonTags(e.target.value)}
                  placeholder="Champion, Decision Maker"
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5"
                />
              </label>
            </>
          )}

          {kind === 'company' && (
            <>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Company Name *
                </span>
                <input
                  required
                  autoFocus
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Nimbus Robotics"
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Domain
                  </span>
                  <input
                    type="text"
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    placeholder="nimbus.ai"
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 font-mono"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    ARR (USD)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={arr}
                    onChange={(e) => setArr(e.target.value)}
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 font-mono"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Employees
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={employees}
                    onChange={(e) => setEmployees(e.target.value)}
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 font-mono"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    City
                  </span>
                  <input
                    type="text"
                    value={companyCity}
                    onChange={(e) => setCompanyCity(e.target.value)}
                    placeholder="Seattle"
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Industry
                </span>
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5"
                />
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={icp}
                  onChange={(e) => setIcp(e.target.checked)}
                />
                <span>Mark as Ideal Customer Profile (ICP)</span>
              </label>
            </>
          )}

          {kind === 'task' && (
            <>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Task Title *
                </span>
                <input
                  required
                  autoFocus
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Send security questionnaire"
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Priority
                  </span>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Due Date
                  </span>
                  <input
                    type="date"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 font-mono"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Company
                </span>
                <select
                  value={taskCompanyId}
                  onChange={(e) => setTaskCompanyId(e.target.value)}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2"
                >
                  <option value="">None</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <div className="flex justify-end gap-2 border-t border-[var(--t-border-light)] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="h-8 rounded-md border border-[var(--t-border-medium)] px-3 text-[12px] font-medium text-[var(--t-font-secondary)] hover:bg-[var(--t-bg-hover)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-8 rounded-md bg-[var(--t-accent)] px-3.5 text-[12px] font-medium text-white hover:bg-[var(--t-accent-hover)]"
            >
              Create
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
