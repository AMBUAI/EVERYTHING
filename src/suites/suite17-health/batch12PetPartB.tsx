import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle, Calendar, CalendarPlus, CheckSquare, Download, ExternalLink, HeartPulse, Plus, Upload,
} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {PetSelectorBar} from './batch12PetPartA';
import {
  buildSimpleIcs,
  computeDurationMinutesHm,
  convertPetWaterToMl,
  createSharedBirthday,
  createSharedReminder,
  exportSimpleStructuredPdf,
  loadPetProfiles,
  makeB12Id,
  PET_TRAVEL_AUTHORITIES,
  readFileAsDataUrlSafe,
  todayYmd,
  type PetAccessoryItem,
  type PetBehaviourLogItem,
  type PetBoardingPlanItem,
  type PetFeedingScheduleItem,
  type PetFoodInventoryItem,
  type PetGroomingItem,
  type PetInsuranceItem,
  type PetMedicationItem,
  type PetMilestoneEvent,
  type PetProfile,
  type PetSleepLogItem,
  type PetTrainingLogItem,
  type PetTrainingSkillItem,
  type PetTravelChecklistItem,
  type PetVaccinationItem,
  type PetVetVisitItem,
  type PetWalkLogItem,
  type PetWaterLogItem,
  type PetWeightEntry,
} from './batch12PetEngines';

function usePetProfilesHook() {
  const [pets, setPets] = useState<PetProfile[]>([]);
  const [selectedPetId, setSelectedPetId] = useState<string>('ALL');

  useEffect(() => {
    loadPetProfiles().then((list) => {
      setPets(list);
      if (list.length > 0) setSelectedPetId(list[0].id);
    });
  }, []);

  const petName = (id: string) => pets.find((p) => p.id === id)?.name || 'Unassigned Pet';
  return {pets, selectedPetId, setSelectedPetId, petName};
}

// #1114 Pet Training Log
const PetTrainingLogTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesHook();
  const [logs, setLogs] = useState<PetTrainingLogItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [category, setCategory] = useState('Obedience');
  const [customCategory, setCustomCategory] = useState('');
  const [durationMin, setDurationMin] = useState('15');
  const [cuesPractised, setCuesPractised] = useState('');
  const [result, setResult] = useState('Success');
  const [rewardNotes, setRewardNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetTrainingLogItem>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b12_pet_training_log')));
  }, []);

  const visible = logs.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId).sort((a, b) => b.dateYmd.localeCompare(a.dateYmd));

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setCategory('Obedience');
    setCustomCategory('');
    setDurationMin('15');
    setCuesPractised('');
    setResult('Success');
    setRewardNotes('');
    setNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Training Session' : 'Log Training Session'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Obedience</option><option>Recall</option><option>Socialisation</option><option>Crate</option><option>Agility</option><option>Custom</option>
            </select>
            {category === 'Custom' && (
              <input value={customCategory} onChange={(e) => setCustomCategory(e.target.value)} placeholder="Custom category *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            )}
            <input type="number" min={1} value={durationMin} onChange={(e) => setDurationMin(e.target.value)} placeholder="Minutes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={result} onChange={(e) => setResult(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Success</option><option>Progressing</option><option>Needs Practice</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={cuesPractised} onChange={(e) => setCuesPractised(e.target.value)} placeholder="Cues / skills practised *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={rewardNotes} onChange={(e) => setRewardNotes(e.target.value)} placeholder="Reward used (clicker, treats...)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Session observations" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1.5">
              <button type="button" onClick={async () => {
                const finalCat = category === 'Custom' ? customCategory.trim() : category;
                if (!finalCat || !cuesPractised.trim()) { setErr('Category and cues practised are required.'); return; }
                setErr('');
                const existing = logs.find((x) => x.id === editingId);
                const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
                const rec: PetTrainingLogItem = {id: editingId || makeB12Id('trn'), kind: 'b12_pet_training_log', petId: targetPet, dateYmd, category: finalCat, durationMin: Math.max(1, Number(durationMin) || 10), cuesPractised: cuesPractised.trim(), result, rewardNotes: rewardNotes.trim(), notes: notes.trim()};
                await dbPut('toolState', rec);
                setLogs((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
                clearForm();
              }} className="flex-1 h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Session' : 'Log Session'}</button>
              {editingId && <button type="button" onClick={clearForm} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
            </div>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {visible.length === 0 && <div className="p-6 text-center text-slate-500">No training sessions logged yet. Record cues practised, duration, and rewards above.</div>}
          {visible.map((l) => (
            <div key={l.id} className="p-3 flex justify-between items-center gap-2">
              <div>
                <span className="font-mono text-slate-400 mr-2">{l.dateYmd}</span>
                <strong>{l.category}</strong> ({petName(l.petId)}) · <span className="font-mono">{l.durationMin}m</span>
                {l.result && <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">{l.result}</span>}
                {' · '}{l.cuesPractised}{l.rewardNotes ? ` · Reward: ${l.rewardNotes}` : ''}{l.notes ? ` · ${l.notes}` : ''}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => {
                  setEditingId(l.id); setSelectedPetId(l.petId); setDateYmd(l.dateYmd);
                  if (['Obedience', 'Recall', 'Socialisation', 'Crate', 'Agility'].includes(l.category)) {
                    setCategory(l.category); setCustomCategory('');
                  } else {
                    setCategory('Custom'); setCustomCategory(l.category);
                  }
                  setDurationMin(String(l.durationMin)); setCuesPractised(l.cuesPractised);
                  setResult(l.result || 'Success'); setRewardNotes(l.rewardNotes || ''); setNotes(l.notes);
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1115 Pet Training Progress Board
const STAGES: PetTrainingSkillItem['stage'][] = ['Not Started', 'Learning', 'Practising', 'Learned'];

const PetTrainingProgressBoardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesHook();
  const [skills, setSkills] = useState<PetTrainingSkillItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [skillName, setSkillName] = useState('');
  const [initialStage, setInitialStage] = useState<PetTrainingSkillItem['stage']>('Not Started');
  const [masteryCriteria, setMasteryCriteria] = useState('5/5 reliable cues outdoors');
  const [milestoneNote, setMilestoneNote] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetTrainingSkillItem>('toolState').then((all) => setSkills(all.filter((x) => x.kind === 'b12_pet_skill')));
  }, []);

  const visible = skills.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId);

  const clearForm = () => {
    setEditingId(null);
    setSkillName('');
    setInitialStage('Not Started');
    setMasteryCriteria('5/5 reliable cues outdoors');
    setMilestoneNote('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input value={skillName} onChange={(e) => setSkillName(e.target.value)} placeholder="Skill / Cue (e.g. Loose Leash) *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={initialStage} onChange={(e) => setInitialStage(e.target.value as PetTrainingSkillItem['stage'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {STAGES.map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
            <input value={masteryCriteria} onChange={(e) => setMasteryCriteria(e.target.value)} placeholder="Owner completion criteria" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={milestoneNote} onChange={(e) => setMilestoneNote(e.target.value)} placeholder="Milestone note" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1.5">
              <button type="button" onClick={async () => {
                if (!skillName.trim()) { setErr('Skill or cue name is required.'); return; }
                setErr('');
                const existing = skills.find((x) => x.id === editingId);
                const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
                const rec: PetTrainingSkillItem = {id: editingId || makeB12Id('skl'), kind: 'b12_pet_skill', petId: targetPet, skillName: skillName.trim(), stage: initialStage, masteryCriteria: masteryCriteria.trim(), sessionsCount: existing?.sessionsCount ?? 0, milestoneNote: milestoneNote.trim()};
                await dbPut('toolState', rec);
                setSkills((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
                clearForm();
              }} className="flex-1 h-9 px-3 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update' : '+ Add Skill'}</button>
              {editingId && <button type="button" onClick={clearForm} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
            </div>
          </div>
        </div>

        {visible.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No training skills added yet. Add a cue above and move it across stages as your pet progresses.</div>}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {STAGES.map((st) => (
            <div key={st} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-2">
              <div className="font-bold text-slate-800 dark:text-slate-100 flex justify-between">
                <span>{st}</span>
                <span className="font-mono text-slate-500">{visible.filter((s) => s.stage === st).length}</span>
              </div>
              {visible.filter((s) => s.stage === st).map((s) => (
                <div key={s.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 space-y-1.5">
                  <div className="font-bold">{s.skillName} <span className="font-normal text-slate-500">({petName(s.petId)})</span></div>
                  <div className="text-[11px] text-slate-500">Goal: {s.masteryCriteria}</div>
                  {s.milestoneNote && <div className="text-[11px] text-slate-400">{s.milestoneNote}</div>}
                  <div className="flex flex-wrap items-center justify-between gap-1 pt-1">
                    <button type="button" onClick={async () => { const u = {...s, sessionsCount: s.sessionsCount + 1}; await dbPut('toolState', u); setSkills((p) => p.map((x) => (x.id === u.id ? u : x))); }} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">Sessions: {s.sessionsCount} +1</button>
                    <select value={s.stage} onChange={async (e) => { const u = {...s, stage: e.target.value as PetTrainingSkillItem['stage']}; await dbPut('toolState', u); setSkills((p) => p.map((x) => (x.id === u.id ? u : x))); }} className="h-6 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]">
                      {STAGES.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { setEditingId(s.id); setSelectedPetId(s.petId); setSkillName(s.skillName); setInitialStage(s.stage); setMasteryCriteria(s.masteryCriteria); setMilestoneNote(s.milestoneNote); }} className="text-[11px] text-blue-600 hover:underline">Edit</button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', s.id); setSkills((p) => p.filter((x) => x.id !== s.id)); }} className="text-[11px] text-rose-600 hover:underline">Remove</button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1116 Pet Behaviour Journal
const PetBehaviourJournalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesHook();
  const [logs, setLogs] = useState<PetBehaviourLogItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [timeHm, setTimeHm] = useState('14:00');
  const [category, setCategory] = useState('Playful');
  const [description, setDescription] = useState('');
  const [trigger, setTrigger] = useState('');
  const [context, setContext] = useState('');
  const [outcome, setOutcome] = useState('');
  const [mediaName, setMediaName] = useState('');
  const [mediaDataUrl, setMediaDataUrl] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetBehaviourLogItem>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b12_pet_behaviour')));
  }, []);

  const visible = logs.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId).sort((a, b) => b.dateYmd.localeCompare(a.dateYmd));

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setTimeHm('14:00');
    setCategory('Playful');
    setDescription('');
    setTrigger('');
    setContext('');
    setOutcome('');
    setMediaName('');
    setMediaDataUrl('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Owner observation log only — no automated behavioural, neurological, or veterinary diagnosis is performed.</span>
        </div>
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Behaviour Observation' : 'Log Behaviour Observation'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="time" value={timeHm} onChange={(e) => setTimeHm(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Calm</option><option>Alert</option><option>Playful</option><option>Anxious</option><option>Reactive</option><option>Restless</option>
            </select>
            <input value={trigger} onChange={(e) => setTrigger(e.target.value)} placeholder="Observed trigger (doorbell, dog...)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Observed behaviour description" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={context} onChange={(e) => setContext(e.target.value)} placeholder="Setting / environment context *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="Observed response / outcome" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <label className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" /> {mediaName || 'Attach Photo/Clip (<2MB)'}
              <input type="file" accept="image/*,video/*" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try { setMediaDataUrl(await readFileAsDataUrlSafe(f)); setMediaName(f.name); } catch (ex) { setErr(ex instanceof Error ? ex.message : 'File error'); }
              }} />
            </label>
            <button type="button" onClick={async () => {
              if (!context.trim()) { setErr('Setting/context note is required.'); return; }
              setErr('');
              const existing = logs.find((x) => x.id === editingId);
              const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
              const rec: PetBehaviourLogItem = {id: editingId || makeB12Id('beh'), kind: 'b12_pet_behaviour', petId: targetPet, dateYmd, timeHm, category, description: description.trim(), trigger: trigger.trim(), context: context.trim(), outcome: outcome.trim(), mediaName: mediaName || undefined, mediaDataUrl: mediaDataUrl || undefined};
              await dbPut('toolState', rec);
              setLogs((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Observation' : 'Record Observation'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="space-y-2">
          {visible.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No behaviour observations recorded yet.</div>}
          {visible.map((b) => (
            <div key={b.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex justify-between items-start gap-3">
              <div className="space-y-1">
                <div><span className="font-mono text-slate-400 mr-2">{b.dateYmd} {b.timeHm}</span><strong>{b.category}</strong> ({petName(b.petId)}){b.trigger ? ` · Trigger: ${b.trigger}` : ''}</div>
                {b.description && <div className="text-slate-700 dark:text-slate-200">{b.description}</div>}
                <div>Context: {b.context}{b.outcome ? ` · Outcome: ${b.outcome}` : ''}</div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => {
                  setEditingId(b.id); setSelectedPetId(b.petId); setDateYmd(b.dateYmd); setTimeHm(b.timeHm);
                  setCategory(b.category); setDescription(b.description || ''); setTrigger(b.trigger);
                  setContext(b.context); setOutcome(b.outcome); setMediaName(b.mediaName || ''); setMediaDataUrl(b.mediaDataUrl || '');
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', b.id); setLogs((p) => p.filter((x) => x.id !== b.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1117 Pet Sleep Journal
const PetSleepJournalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesHook();
  const [logs, setLogs] = useState<PetSleepLogItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [sleepType, setSleepType] = useState<PetSleepLogItem['sleepType']>('Night Sleep');
  const [startHm, setStartHm] = useState('22:30');
  const [endHm, setEndHm] = useState('06:30');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetSleepLogItem>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b12_pet_sleep')));
  }, []);

  const visible = logs.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId).sort((a, b) => b.dateYmd.localeCompare(a.dateYmd));
  const durationHours = Number((computeDurationMinutesHm(startHm, endHm) / 60).toFixed(2));
  const todayTotal = visible.filter((x) => x.dateYmd === dateYmd).reduce((s, x) => s + x.durationHours, 0);
  const weeklyTotal = useMemo(() => {
    const cutoff = Date.now() - 7 * 86400000;
    return visible.filter((x) => Date.parse(`${x.dateYmd}T12:00:00Z`) >= cutoff).reduce((s, x) => s + x.durationHours, 0);
  }, [visible]);

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setSleepType('Night Sleep');
    setStartHm('22:30');
    setEndHm('06:30');
    setNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Owner-recorded sleep &amp; nap estimates only — not wearable telemetry or clinical sleep monitoring.
        </div>
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Rest Block' : 'Log Rest Block (Estimate)'}</h3>
            <span className="font-mono font-bold text-blue-600">{dateYmd}: {todayTotal.toFixed(1)} h · 7-Day: {weeklyTotal.toFixed(1)} h</span>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={sleepType} onChange={(e) => setSleepType(e.target.value as PetSleepLogItem['sleepType'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Night Sleep</option><option>Daytime Nap</option>
            </select>
            <input type="time" value={startHm} onChange={(e) => setStartHm(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="time" value={endHm} onChange={(e) => setEndHm(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="flex gap-1.5">
              <button type="button" onClick={async () => {
                if (durationHours <= 0) { setErr('Start and end times must form a positive sleep duration.'); return; }
                setErr('');
                const existing = logs.find((x) => x.id === editingId);
                const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
                const rec: PetSleepLogItem = {id: editingId || makeB12Id('slp'), kind: 'b12_pet_sleep', petId: targetPet, dateYmd, sleepType, startHm, endHm, durationHours, notes: notes.trim()};
                await dbPut('toolState', rec);
                setLogs((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
                clearForm();
              }} className="flex-1 h-9 px-3 rounded bg-blue-600 text-white font-semibold">{editingId ? `Update (${durationHours}h)` : `Save (${durationHours}h)`}</button>
              {editingId && <button type="button" onClick={clearForm} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
            </div>
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Sleep quality / waking notes" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {visible.length === 0 && <div className="p-6 text-center text-slate-500">No pet sleep entries saved yet.</div>}
          {visible.map((s) => (
            <div key={s.id} className="p-3 flex justify-between items-center gap-2">
              <div><span className="font-mono text-slate-400 mr-2">{s.dateYmd}</span><strong>{s.sleepType}</strong> ({s.startHm}–{s.endHm} · <span className="font-mono">{s.durationHours} h [Owner-Recorded Estimate]</span>) · {petName(s.petId)}{s.notes ? ` · ${s.notes}` : ''}</div>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setEditingId(s.id); setSelectedPetId(s.petId); setDateYmd(s.dateYmd); setSleepType(s.sleepType); setStartHm(s.startHm); setEndHm(s.endHm); setNotes(s.notes); }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', s.id); setLogs((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1118 Pet Water Intake Log
const PetWaterIntakeLogTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesHook();
  const [logs, setLogs] = useState<PetWaterLogItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [amount, setAmount] = useState('250');
  const [unit, setUnit] = useState<PetWaterLogItem['unit']>('mL');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetWaterLogItem>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b12_pet_water')));
  }, []);

  const visible = logs.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId).sort((a, b) => b.dateYmd.localeCompare(a.dateYmd));
  const dailyTotalMl = visible.filter((x) => x.dateYmd === dateYmd).reduce((s, x) => s + x.amountMl, 0);
  const weeklyTotalMl = useMemo(() => {
    const cutoff = Date.now() - 7 * 86400000;
    return visible.filter((x) => Date.parse(`${x.dateYmd}T12:00:00Z`) >= cutoff).reduce((s, x) => s + x.amountMl, 0);
  }, [visible]);

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setAmount('250');
    setUnit('mL');
    setNotes('');
    setErr('');
  };

  const addWater = async (amt: number, u: PetWaterLogItem['unit']) => {
    if (!Number.isFinite(amt) || amt <= 0) {
      setErr('Enter a valid positive water amount.');
      return;
    }
    setErr('');
    const existing = logs.find((x) => x.id === editingId);
    const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
    const rec: PetWaterLogItem = {
      id: editingId || makeB12Id('wtr'),
      kind: 'b12_pet_water',
      petId: targetPet,
      dateYmd,
      timeHm: existing?.timeHm || new Date().toTimeString().slice(0, 5),
      amount: amt,
      unit: u,
      amountMl: convertPetWaterToMl(amt, u),
      notes: notes.trim(),
    };
    await dbPut('toolState', rec);
    setLogs((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
    clearForm();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Hydration tracking only — non-diagnostic record keeping. Contact a veterinarian if you notice sudden excessive thirst or refusal to drink.
        </div>
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Water Serving' : 'Water Intake Serving Log'}</h3>
            <span className="font-mono font-bold text-blue-600">{dateYmd}: {dailyTotalMl} mL ({(dailyTotalMl / 1000).toFixed(2)} L) · 7-Day: {(weeklyTotalMl / 1000).toFixed(2)} L</span>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => addWater(100, 'mL')} className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">+100 mL</button>
            <button type="button" onClick={() => addWater(250, 'mL')} className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">+250 mL</button>
            <button type="button" onClick={() => addWater(1, 'cups')} className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">+1 cup (237 mL)</button>
            <button type="button" onClick={() => addWater(8, 'fl oz')} className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">+8 fl oz</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="flex gap-1">
              <input type="number" step="0.1" value={amount} onChange={(e) => setAmount(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={unit} onChange={(e) => setUnit(e.target.value as PetWaterLogItem['unit'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="mL">mL</option><option value="L">L</option><option value="fl oz">fl oz</option><option value="cups">cups</option>
              </select>
            </div>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Bowl / refill notes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1.5">
              <button type="button" onClick={() => addWater(Number(amount), unit)} className="flex-1 h-9 px-3 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update' : 'Add Serving'}</button>
              {editingId && <button type="button" onClick={clearForm} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {visible.length === 0 && <div className="p-6 text-center text-slate-500">No water servings logged yet.</div>}
          {visible.map((w) => (
            <div key={w.id} className="p-3 flex justify-between items-center gap-2">
              <div className="font-mono"><span className="text-slate-400 mr-2">{w.dateYmd} {w.timeHm}</span><strong>{w.amount} {w.unit}</strong> ({w.amountMl} mL) <span className="font-sans text-slate-500">· {petName(w.petId)}{w.notes ? ` · ${w.notes}` : ''}</span></div>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setEditingId(w.id); setSelectedPetId(w.petId); setDateYmd(w.dateYmd); setAmount(String(w.amount)); setUnit(w.unit); setNotes(w.notes); }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', w.id); setLogs((p) => p.filter((x) => x.id !== w.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1119 Pet Toy & Accessory Register
const PetToyAccessoryRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesHook();
  const [items, setItems] = useState<PetAccessoryItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PetAccessoryItem['category']>('Harness');
  const [sizeSpec, setSizeSpec] = useState('');
  const [condition, setCondition] = useState<PetAccessoryItem['condition']>('Good');
  const [storageLocation, setStorageLocation] = useState('');
  const [purchaseYmd, setPurchaseYmd] = useState(todayYmd);
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetAccessoryItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b12_pet_accessory')));
  }, []);

  const visible = items.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId);

  const clearForm = () => {
    setEditingId(null);
    setName('');
    setCategory('Harness');
    setSizeSpec('');
    setCondition('Good');
    setStorageLocation('');
    setPurchaseYmd(todayYmd());
    setNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Toy / Accessory' : 'Add Pet Toy or Accessory'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Item name (Y-Harness, Rope Toy) *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={category} onChange={(e) => setCategory(e.target.value as PetAccessoryItem['category'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Collar</option><option>Harness</option><option>Leash</option><option>Crate</option><option>Carrier</option><option>Toy</option><option>Other</option>
            </select>
            <input value={sizeSpec} onChange={(e) => setSizeSpec(e.target.value)} placeholder="Size / airline spec" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={condition} onChange={(e) => setCondition(e.target.value as PetAccessoryItem['condition'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Good</option><option>Wear Noted</option><option>Replace Soon</option>
            </select>
            <input value={storageLocation} onChange={(e) => setStorageLocation(e.target.value)} placeholder="Storage spot (Hall closet)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input type="date" value={purchaseYmd} onChange={(e) => setPurchaseYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Fraying, buckle check, cleaning notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!name.trim()) { setErr('Item name is required.'); return; }
              setErr('');
              const existing = items.find((x) => x.id === editingId);
              const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
              const rec: PetAccessoryItem = {id: editingId || makeB12Id('pacc'), kind: 'b12_pet_accessory', petId: targetPet, name: name.trim(), category, sizeSpec: sizeSpec.trim(), condition, storageLocation: storageLocation.trim(), safetyCheckedYmd: todayYmd(), purchaseYmd, notes: notes.trim()};
              await dbPut('toolState', rec);
              setItems((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Item' : 'Add Item'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {visible.length === 0 && <div className="md:col-span-2 p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No toys or accessories registered yet.</div>}
          {visible.map((a) => (
            <div key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex justify-between items-start gap-2">
              <div>
                <div className="flex items-center gap-2"><strong className="text-sm">{a.name}</strong><span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{a.category}</span><span className={`px-2 py-0.5 rounded font-semibold ${a.condition === 'Replace Soon' ? 'bg-rose-100 text-rose-800' : a.condition === 'Wear Noted' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{a.condition}</span></div>
                <div className="text-slate-500 mt-0.5">{petName(a.petId)}{a.sizeSpec ? ` · Size: ${a.sizeSpec}` : ''}{a.storageLocation ? ` · Spot: ${a.storageLocation}` : ''} · Checked {a.safetyCheckedYmd}</div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setEditingId(a.id); setSelectedPetId(a.petId); setName(a.name); setCategory(a.category); setSizeSpec(a.sizeSpec); setCondition(a.condition); setStorageLocation(a.storageLocation || ''); setPurchaseYmd(a.purchaseYmd); setNotes(a.notes); }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', a.id); setItems((p) => p.filter((x) => x.id !== a.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1120 Pet Insurance Record Manager
const PetInsuranceRecordManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesHook();
  const [policies, setPolicies] = useState<PetInsuranceItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [provider, setProvider] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [coverageSummary, setCoverageSummary] = useState('');
  const [startYmd, setStartYmd] = useState('');
  const [renewalYmd, setRenewalYmd] = useState('');
  const [premiumAmount, setPremiumAmount] = useState('');
  const [contactDetails, setContactDetails] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState('');
  const [claimReason, setClaimReason] = useState('');
  const [claimAmount, setClaimAmount] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetInsuranceItem>('toolState').then((all) => setPolicies(all.filter((x) => x.kind === 'b12_pet_insurance')));
  }, []);

  const visible = policies.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId);

  const clearForm = () => {
    setEditingId(null);
    setProvider('');
    setPolicyNumber('');
    setCoverageSummary('');
    setStartYmd('');
    setRenewalYmd('');
    setPremiumAmount('');
    setContactDetails('');
    setAttachmentName('');
    setAttachmentDataUrl('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Local personal insurance records only — policy details and claim statuses are owner-entered and not verified directly with insurers.
        </div>
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Insurance Policy' : 'Add Pet Insurance Policy'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="Insurer provider *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={policyNumber} onChange={(e) => setPolicyNumber(e.target.value)} placeholder="Policy # *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={premiumAmount} onChange={(e) => setPremiumAmount(e.target.value)} placeholder="Premium ($/mo or /yr)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <label>Start Date<input type="date" value={startYmd} onChange={(e) => setStartYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Renewal Date<input type="date" value={renewalYmd} onChange={(e) => setRenewalYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Insurer Contact<input value={contactDetails} onChange={(e) => setContactDetails(e.target.value)} placeholder="Phone / claims email" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <input value={coverageSummary} onChange={(e) => setCoverageSummary(e.target.value)} placeholder="Coverage notes (deductible, co-pay, exclusions)" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <label className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" /> {attachmentName || 'Attach Policy PDF'}
              <input type="file" accept="image/*,.pdf" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try { setAttachmentDataUrl(await readFileAsDataUrlSafe(f)); setAttachmentName(f.name); } catch (ex) { setErr(ex instanceof Error ? ex.message : 'File error'); }
              }} />
            </label>
            <button type="button" onClick={async () => {
              if (!provider.trim() || !policyNumber.trim()) { setErr('Insurer provider and policy number are required.'); return; }
              setErr('');
              const existing = policies.find((x) => x.id === editingId);
              const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
              const rec: PetInsuranceItem = {id: editingId || makeB12Id('pins'), kind: 'b12_pet_insurance', petId: targetPet, provider: provider.trim(), policyNumber: policyNumber.trim(), coverageSummary: coverageSummary.trim(), startYmd, renewalYmd, premiumAmount: premiumAmount.trim(), contactDetails: contactDetails.trim(), attachmentName: attachmentName || undefined, attachmentDataUrl: attachmentDataUrl || undefined, claimsLog: existing?.claimsLog || []};
              await dbPut('toolState', rec);
              setPolicies((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Policy' : 'Save Policy'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="space-y-3">
          {visible.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No pet insurance records saved yet.</div>}
          {visible.map((ins) => (
            <div key={ins.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
              <div className="flex flex-wrap justify-between items-start gap-2">
                <div>
                  <strong className="text-sm">{ins.provider}</strong> · <span className="font-mono">{ins.policyNumber}</span> ({petName(ins.petId)})
                  <div className="text-slate-500">{ins.startYmd ? `Start: ${ins.startYmd} · ` : ''}Renewal: <strong>{ins.renewalYmd || 'N/A'}</strong> · Premium: {ins.premiumAmount || '—'}{ins.contactDetails ? ` · Contact: ${ins.contactDetails}` : ''} · {ins.coverageSummary}</div>
                </div>
                <div className="flex gap-2">
                  {ins.attachmentDataUrl && <a href={ins.attachmentDataUrl} download={ins.attachmentName || 'policy'} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-blue-600">Document</a>}
                  {ins.renewalYmd && (
                    <button type="button" onClick={async () => { await createSharedReminder({title: `Pet Insurance Renewal: ${petName(ins.petId)}`, description: `${ins.provider} (${ins.policyNumber})`, date: ins.renewalYmd, time: '09:00'}); showToast('Renewal reminder added (#314)', 'success'); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><CalendarPlus className="w-3.5 h-3.5" /> Reminder</button>
                  )}
                  <button type="button" onClick={() => {
                    setEditingId(ins.id); setSelectedPetId(ins.petId); setProvider(ins.provider); setPolicyNumber(ins.policyNumber);
                    setCoverageSummary(ins.coverageSummary); setStartYmd(ins.startYmd || ''); setRenewalYmd(ins.renewalYmd);
                    setPremiumAmount(ins.premiumAmount); setContactDetails(ins.contactDetails || '');
                    setAttachmentName(ins.attachmentName || ''); setAttachmentDataUrl(ins.attachmentDataUrl || '');
                  }} className="text-blue-600 hover:underline">Edit</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', ins.id); setPolicies((p) => p.filter((x) => x.id !== ins.id)); }} className="text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 items-center">
                <input value={claimReason} onChange={(e) => setClaimReason(e.target.value)} placeholder="Claim reason" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input value={claimAmount} onChange={(e) => setClaimAmount(e.target.value)} placeholder="$ Amount" className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={async () => {
                  if (!claimReason.trim()) return;
                  const u: PetInsuranceItem = {...ins, claimsLog: [{dateYmd: todayYmd(), reason: claimReason.trim(), amount: claimAmount || '0', status: 'Submitted'}, ...ins.claimsLog]};
                  await dbPut('toolState', u);
                  setPolicies((p) => p.map((x) => (x.id === u.id ? u : x)));
                  setClaimReason(''); setClaimAmount('');
                }} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium">+ Log Claim</button>
              </div>
              {ins.claimsLog.length > 0 && (
                <div className="space-y-1 font-mono text-[11px]">
                  {ins.claimsLog.map((c, idx) => <div key={idx} className="p-1.5 rounded bg-slate-50 dark:bg-slate-950">{c.dateYmd} · {c.reason} · {c.amount} ({c.status})</div>)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1121 Pet Boarding & Sitting Planner
const DEFAULT_HANDOVER_ITEMS = [
  'Food & measuring scoop packed',
  'Medications & written vet instructions packed',
  'Collar with ID tag & backup leash checked',
  'Vaccination certificates ready for facility/sitter',
  'Emergency vet & backup contact confirmed',
];

const PetBoardingPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesHook();
  const [plans, setPlans] = useState<PetBoardingPlanItem[]>([]);
  const [feedings, setFeedings] = useState<PetFeedingScheduleItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [facilityOrSitter, setFacilityOrSitter] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [feedingInstructions, setFeedingInstructions] = useState('');
  const [startYmd, setStartYmd] = useState(todayYmd);
  const [endYmd, setEndYmd] = useState(todayYmd);
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetBoardingPlanItem | PetFeedingScheduleItem>('toolState').then((all) => {
      setPlans(all.filter((x): x is PetBoardingPlanItem => x.kind === 'b12_pet_boarding'));
      setFeedings(all.filter((x): x is PetFeedingScheduleItem => x.kind === 'b12_pet_feeding'));
    });
  }, []);

  const visible = plans.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId);
  const activePetId = selectedPetId === 'ALL' ? (pets[0]?.id || 'default') : selectedPetId;

  const clearForm = () => {
    setEditingId(null);
    setFacilityOrSitter('');
    setContactPhone('');
    setEmergencyContact('');
    setFeedingInstructions('');
    setStartYmd(todayYmd());
    setEndYmd(todayYmd());
    setNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Boarding / Sitting Plan' : 'New Boarding or Sitting Plan'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input value={facilityOrSitter} onChange={(e) => setFacilityOrSitter(e.target.value)} placeholder="Facility or Sitter name *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="Caregiver phone" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="Emergency contact" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <label>Drop-off<input type="date" value={startYmd} onChange={(e) => setStartYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Pick-up<input type="date" value={endYmd} onChange={(e) => setEndYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <input value={feedingInstructions} onChange={(e) => setFeedingInstructions(e.target.value)} placeholder="Feeding instructions for stay" className="flex-1 min-w-[200px] h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => {
              const linked = feedings.filter((f) => f.petId === activePetId);
              if (linked.length === 0) { setErr('No #1102 feeding schedules found for selected pet.'); return; }
              setErr('');
              setFeedingInstructions(linked.map((f) => `${f.timeHm} ${f.mealName}: ${f.foodType} (${f.portion})`).join(' | '));
            }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium">Pull #1102 Feeding</button>
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Routine & special instructions" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!facilityOrSitter.trim()) { setErr('Facility or sitter name is required.'); return; }
              if (endYmd < startYmd) { setErr('Pick-up date cannot be before drop-off date.'); return; }
              setErr('');
              const existing = plans.find((x) => x.id === editingId);
              const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
              const rec: PetBoardingPlanItem = {
                id: editingId || makeB12Id('brd'),
                kind: 'b12_pet_boarding',
                petId: targetPet,
                facilityOrSitter: facilityOrSitter.trim(),
                contactPhone: contactPhone.trim(),
                emergencyContact: emergencyContact.trim(),
                feedingInstructions: feedingInstructions.trim(),
                startYmd,
                endYmd,
                checklist: existing?.checklist || DEFAULT_HANDOVER_ITEMS.map((label, i) => ({id: `chk_${i}`, label, done: false})),
                notes: notes.trim(),
              };
              await dbPut('toolState', rec);
              setPlans((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Stay Plan' : 'Create Stay Plan'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="space-y-3">
          {visible.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No boarding or sitting plans created yet.</div>}
          {visible.map((pl) => (
            <div key={pl.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong className="text-sm">{pl.facilityOrSitter}</strong> ({petName(pl.petId)}) · <span className="font-mono">{pl.startYmd} → {pl.endYmd}</span>
                  {pl.contactPhone && <span className="text-slate-500 ml-2">{pl.contactPhone}</span>}
                  {pl.emergencyContact && <div className="text-slate-500 mt-0.5">Emergency: {pl.emergencyContact}</div>}
                  {pl.feedingInstructions && <div className="text-slate-600 dark:text-slate-300 mt-0.5">Feeding: {pl.feedingInstructions}</div>}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={async () => {
                    const bytes = await exportSimpleStructuredPdf(
                      `BOARDING HANDOVER: ${petName(pl.petId)}`,
                      `${pl.facilityOrSitter} (${pl.startYmd} to ${pl.endYmd})`,
                      [
                        {heading: 'Contacts & Feeding', lines: [`Caregiver Phone: ${pl.contactPhone || 'N/A'}`, `Emergency Contact: ${pl.emergencyContact || 'N/A'}`, `Feeding: ${pl.feedingInstructions || 'N/A'}`, pl.notes || 'No extra notes.']},
                        {heading: 'Handover Checklist', lines: pl.checklist.map((c) => `[${c.done ? 'X' : ' '}] ${c.label}`)},
                      ]
                    );
                    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `boarding-${petName(pl.petId).toLowerCase()}.pdf`);
                  }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF</button>
                  <button type="button" onClick={() => {
                    setEditingId(pl.id); setSelectedPetId(pl.petId); setFacilityOrSitter(pl.facilityOrSitter);
                    setContactPhone(pl.contactPhone); setEmergencyContact(pl.emergencyContact || '');
                    setFeedingInstructions(pl.feedingInstructions || ''); setStartYmd(pl.startYmd); setEndYmd(pl.endYmd); setNotes(pl.notes);
                  }} className="text-blue-600 hover:underline">Edit</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', pl.id); setPlans((p) => p.filter((x) => x.id !== pl.id)); }} className="text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {pl.checklist.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 cursor-pointer p-1.5 rounded bg-slate-50 dark:bg-slate-950">
                    <input type="checkbox" checked={c.done} onChange={async () => {
                      const u: PetBoardingPlanItem = {...pl, checklist: pl.checklist.map((it) => (it.id === c.id ? {...it, done: !it.done} : it))};
                      await dbPut('toolState', u);
                      setPlans((p) => p.map((x) => (x.id === u.id ? u : x)));
                    }} />
                    <span className={c.done ? 'line-through text-slate-400' : ''}>{c.label}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1122 Pet Sitter Instruction Sheet
const PetSitterInstructionSheetTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId} = usePetProfilesHook();
  const [feedings, setFeedings] = useState<PetFeedingScheduleItem[]>([]);
  const [meds, setMeds] = useState<PetMedicationItem[]>([]);
  const [walks, setWalks] = useState<PetWalkLogItem[]>([]);
  const [incProfile, setIncProfile] = useState(true);
  const [incAllergies, setIncAllergies] = useState(true);
  const [incFeeding, setIncFeeding] = useState(true);
  const [incMeds, setIncMeds] = useState(true);
  const [incWalking, setIncWalking] = useState(true);
  const [incVet, setIncVet] = useState(true);
  const [incEmergency, setIncEmergency] = useState(true);
  const [customNotes, setCustomNotes] = useState('Do not feed table scraps. Keep gates latched.');

  useEffect(() => {
    dbGetAll<PetFeedingScheduleItem | PetMedicationItem | PetWalkLogItem>('toolState').then((all) => {
      setFeedings(all.filter((x): x is PetFeedingScheduleItem => x.kind === 'b12_pet_feeding'));
      setMeds(all.filter((x): x is PetMedicationItem => x.kind === 'b12_pet_med'));
      setWalks(all.filter((x): x is PetWalkLogItem => x.kind === 'b12_pet_walk'));
    });
  }, []);

  const activePet = pets.find((p) => p.id === selectedPetId) || pets[0];
  const petFeedings = activePet ? feedings.filter((f) => f.petId === activePet.id) : [];
  const petMeds = activePet ? meds.filter((m) => m.petId === activePet.id) : [];
  const petWalks = activePet ? walks.filter((w) => w.petId === activePet.id) : [];

  const sections = useMemo(() => {
    if (!activePet) return [];
    const list: Array<{heading: string; lines: string[]}> = [];
    if (incProfile) {
      list.push({
        heading: 'Pet Identification',
        lines: [`Name: ${activePet.name} (${activePet.species}${activePet.breed ? ` / ${activePet.breed}` : ''})`, `Microchip: ${activePet.microchipId || 'None listed'} · Sex: ${activePet.sex}`],
      });
    }
    if (incAllergies) {
      list.push({heading: 'Allergies & Sensitivities', lines: [activePet.allergies || 'None recorded by owner.']});
    }
    if (incFeeding) {
      list.push({
        heading: 'Feeding Instructions (Owner-Configured)',
        lines: petFeedings.length ? petFeedings.map((f) => `${f.timeHm} — ${f.mealName}: ${f.foodType} (${f.portion})${f.notes ? ` [${f.notes}]` : ''}`) : ['No feeding entries saved for this pet.'],
      });
    }
    if (incMeds) {
      list.push({
        heading: 'Medication Instructions (Vet-Prescribed Only)',
        lines: petMeds.length ? petMeds.map((m) => `${m.scheduleTimeHm} — ${m.medName}: ${m.prescribedInstruction}`) : ['No medication entries saved for this pet.'],
      });
    }
    if (incWalking) {
      list.push({
        heading: 'Walking Routine & Routes',
        lines: petWalks.length
          ? petWalks.slice(0, 5).map((w) => `${w.startHm} (${w.durationMin} min, ${w.distanceKm} km)${w.routeNotes ? ` · Route: ${w.routeNotes}` : ''}${w.behaviourNote ? ` · Behaviour: ${w.behaviourNote}` : ''}`)
          : ['No recent walk logs saved for this pet; follow owner walk instructions below.'],
      });
    }
    if (incVet) {
      list.push({heading: 'Veterinarian Contact', lines: [`Clinic: ${activePet.vetClinic || 'Not listed'}`, `Phone: ${activePet.vetPhone || 'Not listed'}`]});
    }
    if (incEmergency) {
      list.push({heading: 'Owner Emergency Contact & House Notes', lines: [`Emergency Contact: ${activePet.emergencyContact || 'Not listed'}`, customNotes]});
    }
    return list;
  }, [activePet, incProfile, incAllergies, incFeeding, incMeds, incWalking, incVet, incEmergency, petFeedings, petMeds, petWalks, customNotes]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3 text-blue-900 dark:text-blue-200">
          Privacy notice: <strong>Only include information selected by owner</strong>. Uncheck any category below before exporting or sharing.
        </div>
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        {!activePet ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">Create a pet profile in #1101 first to generate a tailored Sitter Instruction Sheet.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
              <h3 className="font-bold text-sm">Owner Selection Controls</h3>
              {[
                ['Include Pet Profile & Microchip', incProfile, setIncProfile],
                ['Include Allergies & Sensitivities', incAllergies, setIncAllergies],
                ['Include Feeding Schedule', incFeeding, setIncFeeding],
                ['Include Medications', incMeds, setIncMeds],
                ['Include Walking Routine', incWalking, setIncWalking],
                ['Include Veterinarian Details', incVet, setIncVet],
                ['Include Emergency Contact & House Notes', incEmergency, setIncEmergency],
              ].map(([lbl, val, setter]) => (
                <label key={lbl as string} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={val as boolean} onChange={(e) => (setter as React.Dispatch<React.SetStateAction<boolean>>)(e.target.checked)} />
                  <span>{lbl as string}</span>
                </label>
              ))}
              <label className="block pt-1">Additional House / Walk Instructions<textarea rows={2} value={customNotes} onChange={(e) => setCustomNotes(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" onClick={async () => {
                  const bytes = await exportSimpleStructuredPdf(`PET SITTER SHEET: ${activePet.name}`, 'Only includes information selected by owner', sections);
                  downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `sitter-sheet-${activePet.name.toLowerCase()}.pdf`);
                }} className="px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5"><Download className="w-3.5 h-3.5" /> Export Tailored PDF</button>
                <button type="button" onClick={() => {
                  const txt = sections.map((s) => `## ${s.heading}\n${s.lines.join('\n')}`).join('\n\n');
                  downloadText(txt, `sitter-sheet-${activePet.name.toLowerCase()}.txt`);
                }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export TXT</button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="font-bold text-sm">Live Preview ({activePet.name})</h3>
              {sections.map((s) => (
                <div key={s.heading} className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 space-y-1">
                  <div className="font-bold text-slate-800 dark:text-slate-200">{s.heading}</div>
                  {s.lines.map((l, i) => <div key={i} className="text-slate-600 dark:text-slate-300">{l}</div>)}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1123 Pet Travel Document Checker
const DEFAULT_TRAVEL_DOCS = [
  'ISO 15-digit Microchip confirmation certificate',
  'Current Rabies & core vaccination certificate (#1106 linked)',
  'Official Veterinary Health Certificate / Export permit',
  'Approved airline / carrier crate dimensions check',
  'Treaty / destination authority entry rules verified',
];

const PetTravelDocumentCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesHook();
  const [vaccines, setVaccines] = useState<PetVaccinationItem[]>([]);
  const [lists, setLists] = useState<PetTravelChecklistItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tripTitle, setTripTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [travelDateYmd, setTravelDateYmd] = useState(todayYmd);
  const [carrierInfo, setCarrierInfo] = useState('');
  const [verificationNotes, setVerificationNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetVaccinationItem | PetTravelChecklistItem>('toolState').then((all) => {
      setVaccines(all.filter((x): x is PetVaccinationItem => x.kind === 'b12_pet_vaccine'));
      setLists(all.filter((x): x is PetTravelChecklistItem => x.kind === 'b12_pet_travel'));
    });
  }, []);

  const visibleVaccines = vaccines.filter((v) => selectedPetId === 'ALL' || v.petId === selectedPetId);
  const visibleLists = lists.filter((l) => selectedPetId === 'ALL' || l.petId === selectedPetId);

  const clearForm = () => {
    setEditingId(null);
    setTripTitle('');
    setDestination('');
    setTravelDateYmd(todayYmd());
    setCarrierInfo('');
    setVerificationNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Organisational checklist only — import quarantine, blood titer, and airline pet rules change frequently and are never invented or guaranteed here. Verify directly with official authorities below.
        </div>
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold text-sm">Official Pet Travel Authorities</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PET_TRAVEL_AUTHORITIES.map((a) => (
              <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-start justify-between gap-2">
                <div><div className="font-semibold text-blue-600 dark:text-blue-400">{a.name}</div><div className="text-slate-500">{a.note}</div></div>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
              </a>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold text-sm">Linked Vaccination Records (#1106): {visibleVaccines.length} on file</div>
          {visibleVaccines.length === 0 ? <div className="text-slate-500">No vaccinations stored yet for selected pet.</div> : (
            <div className="flex flex-wrap gap-1.5 font-mono">
              {visibleVaccines.map((v) => <span key={v.id} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">{v.vaccineName} · Given {v.administeredYmd}{v.nextDueYmd ? ` · Due ${v.nextDueYmd}` : ''} [{v.sourceStatus}]</span>)}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Travel Checklist' : 'New Travel Checklist'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={tripTitle} onChange={(e) => setTripTitle(e.target.value)} placeholder="Trip label *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Destination country/region" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={travelDateYmd} onChange={(e) => setTravelDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={carrierInfo} onChange={(e) => setCarrierInfo(e.target.value)} placeholder="Crate / airline carrier notes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={verificationNotes} onChange={(e) => setVerificationNotes(e.target.value)} placeholder="Authority verification notes" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={async () => {
              if (!tripTitle.trim()) { setErr('Trip label is required.'); return; }
              setErr('');
              const existing = lists.find((x) => x.id === editingId);
              const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
              const rec: PetTravelChecklistItem = {
                id: editingId || makeB12Id('ptrv'),
                kind: 'b12_pet_travel',
                petId: targetPet,
                tripTitle: tripTitle.trim(),
                destination: destination.trim(),
                travelDateYmd,
                carrierInfo: carrierInfo.trim(),
                verificationNotes: verificationNotes.trim(),
                items: existing?.items || DEFAULT_TRAVEL_DOCS.map((label, i) => ({id: `td_${i}`, label, checked: false, note: ''})),
              };
              await dbPut('toolState', rec);
              setLists((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Checklist' : 'Create Travel Checklist'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="space-y-3">
          {visibleLists.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No travel document checklists saved yet.</div>}
          {visibleLists.map((l) => (
            <div key={l.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between items-center gap-2">
                <div>
                  <strong>{l.tripTitle} ({petName(l.petId)} · {l.destination || 'Destination TBD'} · {l.travelDateYmd})</strong>
                  {(l.carrierInfo || l.verificationNotes) && (
                    <div className="text-slate-500 mt-0.5">{l.carrierInfo ? `Carrier: ${l.carrierInfo}` : ''}{l.carrierInfo && l.verificationNotes ? ' · ' : ''}{l.verificationNotes ? `Verification: ${l.verificationNotes}` : ''}</div>
                  )}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => {
                    setEditingId(l.id); setSelectedPetId(l.petId); setTripTitle(l.tripTitle);
                    setDestination(l.destination); setTravelDateYmd(l.travelDateYmd);
                    setCarrierInfo(l.carrierInfo || ''); setVerificationNotes(l.verificationNotes || '');
                  }} className="text-blue-600 hover:underline">Edit</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLists((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
              {l.items.map((it) => (
                <label key={it.id} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={it.checked} onChange={async () => {
                    const u: PetTravelChecklistItem = {...l, items: l.items.map((x) => (x.id === it.id ? {...x, checked: !x.checked} : x))};
                    await dbPut('toolState', u);
                    setLists((p) => p.map((x) => (x.id === u.id ? u : x)));
                  }} />
                  <span className={it.checked ? 'line-through text-slate-400' : ''}>{it.label}</span>
                </label>
              ))}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1124 Pet Birthday & Milestone Calendar
const PetBirthdayMilestoneCalendarTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const [pets, setPets] = useState<PetProfile[]>([]);
  const [vaccines, setVaccines] = useState<PetVaccinationItem[]>([]);
  const [grooming, setGrooming] = useState<PetGroomingItem[]>([]);
  const [vetVisits, setVetVisits] = useState<PetVetVisitItem[]>([]);
  const [milestones, setMilestones] = useState<PetMilestoneEvent[]>([]);
  const [monthYm, setMonthYm] = useState(() => todayYmd().slice(0, 7));

  const [editingId, setEditingId] = useState<string | null>(null);
  const [milestonePetId, setMilestonePetId] = useState<string>('default');
  const [title, setTitle] = useState('');
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [category, setCategory] = useState<PetMilestoneEvent['category']>('Milestone');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetProfile | PetVaccinationItem | PetGroomingItem | PetVetVisitItem | PetMilestoneEvent>('toolState').then((all) => {
      const petList = all.filter((x): x is PetProfile => x.kind === 'b12_pet_profile');
      setPets(petList);
      if (petList.length > 0) setMilestonePetId(petList[0].id);
      setVaccines(all.filter((x): x is PetVaccinationItem => x.kind === 'b12_pet_vaccine'));
      setGrooming(all.filter((x): x is PetGroomingItem => x.kind === 'b12_pet_groom'));
      setVetVisits(all.filter((x): x is PetVetVisitItem => x.kind === 'b12_pet_vet'));
      setMilestones(all.filter((x): x is PetMilestoneEvent => x.kind === 'b12_pet_milestone'));
    });
  }, []);

  const petName = (id: string) => pets.find((p) => p.id === id)?.name || 'Pet';

  const events = useMemo(() => {
    const out: Array<{dateYmd: string; label: string; kind: string}> = [];
    const yr = monthYm.slice(0, 4);
    for (const p of pets) {
      if (p.birthDate?.length >= 10) out.push({dateYmd: `${yr}-${p.birthDate.slice(5, 10)}`, label: `${p.name} Birthday`, kind: 'Birthday'});
      if (p.adoptionDate && p.adoptionDate.length >= 10) out.push({dateYmd: `${yr}-${p.adoptionDate.slice(5, 10)}`, label: `${p.name} Adoption Day`, kind: 'Adoption'});
    }
    for (const v of vaccines) if (v.nextDueYmd) out.push({dateYmd: v.nextDueYmd, label: `${petName(v.petId)}: ${v.vaccineName} Due`, kind: 'Vaccine'});
    for (const g of grooming) if (g.nextDueYmd) out.push({dateYmd: g.nextDueYmd, label: `${petName(g.petId)}: ${g.taskName}`, kind: 'Grooming'});
    for (const vt of vetVisits) if (vt.followUpYmd) out.push({dateYmd: vt.followUpYmd, label: `${petName(vt.petId)}: Vet Follow-up`, kind: 'Vet'});
    for (const m of milestones) out.push({dateYmd: m.dateYmd, label: `${petName(m.petId)}: ${m.title}`, kind: m.category});
    return out.sort((a, b) => a.dateYmd.localeCompare(b.dateYmd));
  }, [pets, vaccines, grooming, vetVisits, milestones, monthYm]);

  const monthEvents = events.filter((e) => e.dateYmd.startsWith(monthYm));
  const [yrNum, moNum] = monthYm.split('-').map(Number);
  const daysInMonth = new Date(yrNum || 2026, moNum || 1, 0).getDate();
  const firstWeekday = new Date(yrNum || 2026, (moNum || 1) - 1, 1).getDay();

  const clearMilestoneForm = () => {
    setEditingId(null);
    setTitle('');
    setDateYmd(todayYmd());
    setCategory('Milestone');
    setNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-blue-600" />
            <strong className="text-sm">Month:</strong>
            <input type="month" value={monthYm} onChange={(e) => setMonthYm(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {pets.filter((p) => p.birthDate).map((p) => (
              <button key={p.id} type="button" onClick={async () => {
                await createSharedBirthday(`${p.name} (${p.species})`, p.birthDate);
                showToast(`Synced ${p.name}'s birthday to Birthday Tracker (#314)`, 'success');
              }} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700">Sync {p.name} Birthday (#314)</button>
            ))}
            {onOpenTool && <button type="button" onClick={() => onOpenTool('b12-1101-pet-profile-manager')} className="px-2.5 py-1.5 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">Edit Pets</button>}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Custom Milestone' : 'Add Milestone or Celebration'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select value={milestonePetId} onChange={(e) => setMilestonePetId(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {pets.length === 0 ? <option value="default">Default Pet</option> : pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Milestone title (First Gotcha Day, 5th Birthday) *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={category} onChange={(e) => setCategory(e.target.value as PetMilestoneEvent['category'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Celebration</option><option>Milestone</option><option>Reminder</option>
            </select>
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Celebration plan / milestone note" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!title.trim() || !dateYmd) { setErr('Milestone title and date are required.'); return; }
              setErr('');
              const rec: PetMilestoneEvent = {id: editingId || makeB12Id('pmil'), kind: 'b12_pet_milestone', petId: milestonePetId, title: title.trim(), dateYmd, category, notes: notes.trim()};
              await dbPut('toolState', rec);
              setMilestones((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              setMonthYm(dateYmd.slice(0, 7));
              clearMilestoneForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Milestone' : 'Save Milestone'}</button>
            {editingId && <button type="button" onClick={clearMilestoneForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="grid grid-cols-7 gap-1 text-center font-bold text-slate-500 pb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d}>{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({length: firstWeekday}).map((_, i) => <div key={`e_${i}`} className="min-h-[54px] rounded bg-slate-50/50 dark:bg-slate-950/30" />)}
            {Array.from({length: daysInMonth}).map((_, idx) => {
              const day = idx + 1;
              const ymd = `${monthYm}-${String(day).padStart(2, '0')}`;
              const dayEvs = monthEvents.filter((e) => e.dateYmd === ymd);
              return (
                <div key={day} className="min-h-[54px] rounded border border-slate-200 dark:border-slate-800 p-1 text-[10px]">
                  <div className="font-mono font-bold text-slate-600 dark:text-slate-300">{day}</div>
                  {dayEvs.map((ev, k) => (
                    <div key={k} className="mt-0.5 px-1 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200 truncate" title={ev.label}>{ev.label}</div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Owner Milestones ({milestones.length})</h3>
          {milestones.length === 0 ? (
            <div className="text-slate-500">No custom owner milestones saved yet.</div>
          ) : (
            milestones.map((m) => (
              <div key={m.id} className="flex flex-wrap justify-between items-center gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <div><strong className="font-mono mr-2">{m.dateYmd}</strong><span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 mr-1.5">{m.category}</span>{petName(m.petId)}: {m.title}{m.notes ? ` — ${m.notes}` : ''}</div>
                <div className="flex gap-2 items-center">
                  <button type="button" onClick={async () => { await createSharedReminder({title: `${petName(m.petId)}: ${m.title}`, description: m.notes || m.category, date: m.dateYmd, time: '09:00'}); showToast('Milestone reminder added (#314)', 'success'); }} className="text-emerald-600 hover:underline flex items-center gap-1"><CalendarPlus className="w-3.5 h-3.5" /> Remind</button>
                  <button type="button" onClick={() => { setEditingId(m.id); setMilestonePetId(m.petId); setTitle(m.title); setDateYmd(m.dateYmd); setCategory(m.category); setNotes(m.notes); }} className="text-blue-600 hover:underline">Edit</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', m.id); setMilestones((p) => p.filter((x) => x.id !== m.id)); }} className="text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">All Combined Calendar Milestones ({events.length})</h3>
          {events.length === 0 && <div className="text-slate-500">Add birth dates, custom milestones, vaccines, vet follow-ups, or grooming schedules to see events here.</div>}
          {events.map((ev, i) => (
            <div key={i} className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
              <span><strong className="font-mono mr-2">{ev.dateYmd}</strong> <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 mr-1">{ev.kind}</span> {ev.label}</span>
              <button type="button" onClick={() => downloadText(buildSimpleIcs(ev.label, ev.dateYmd, '09:00', ev.kind), `pet-milestone-${ev.dateYmd}.ics`, 'text/calendar;charset=utf-8')} className="text-blue-600 hover:underline">Export .ics</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1125 Pet Care Dashboard
const PetCareDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [pets, setPets] = useState<PetProfile[]>([]);
  const [selectedPetId, setSelectedPetId] = useState<string>('ALL');
  const [allRecords, setAllRecords] = useState<Array<{kind?: string; petId?: string; nextDueYmd?: string; lastFedDate?: string; vaccineName?: string; taskName?: string}>>([]);

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('toolState').then((all) => {
      const petList = all.filter((x): x is PetProfile & Record<string, unknown> => x.kind === 'b12_pet_profile') as unknown as PetProfile[];
      setPets(petList);
      setAllRecords(all.filter((x) => typeof x.kind === 'string' && x.kind.startsWith('b12_pet_')) as Array<{kind?: string; petId?: string; nextDueYmd?: string; lastFedDate?: string; vaccineName?: string; taskName?: string}>);
    });
  }, []);

  const scoped = allRecords.filter((r) => selectedPetId === 'ALL' || r.petId === selectedPetId);
  const countKind = (k: string) => scoped.filter((r) => r.kind === k).length;

  const summaryCards: Array<[string, number, string]> = [
    ['Pet Profiles', pets.length, 'b12-1101-pet-profile-manager'],
    ['Feeding Schedules', countKind('b12_pet_feeding'), 'b12-1102-pet-feeding-schedule'],
    ['Food Inventory', countKind('b12_pet_food_inv'), 'b12-1103-pet-food-inventory'],
    ['Vaccinations', countKind('b12_pet_vaccine'), 'b12-1106-pet-vaccination-record'],
    ['Medications', countKind('b12_pet_med'), 'b12-1107-pet-medication-schedule'],
    ['Vet Visits', countKind('b12_pet_vet'), 'b12-1108-vet-visit-register'],
    ['Grooming', countKind('b12_pet_groom'), 'b12-1110-pet-grooming-schedule'],
    ['Exercise & Walks', countKind('b12_pet_exercise') + countKind('b12_pet_walk'), 'b12-1113-pet-walk-journal'],
    ['Training Skills', countKind('b12_pet_skill'), 'b12-1115-pet-training-progress-board'],
    ['Insurance Policies', countKind('b12_pet_insurance'), 'b12-1120-pet-insurance-record-manager'],
    ['Boarding Plans', countKind('b12_pet_boarding'), 'b12-1121-pet-boarding-sitting-planner'],
  ];

  const quickTools = [
    ['#1101 Profiles', 'b12-1101-pet-profile-manager'],
    ['#1102 Feeding', 'b12-1102-pet-feeding-schedule'],
    ['#1103 Food Stock', 'b12-1103-pet-food-inventory'],
    ['#1105 Weight', 'b12-1105-pet-weight-journal'],
    ['#1106 Vaccines', 'b12-1106-pet-vaccination-record'],
    ['#1107 Meds', 'b12-1107-pet-medication-schedule'],
    ['#1108 Vet Visits', 'b12-1108-vet-visit-register'],
    ['#1110 Grooming', 'b12-1110-pet-grooming-schedule'],
    ['#1113 Walks', 'b12-1113-pet-walk-journal'],
    ['#1115 Training Board', 'b12-1115-pet-training-progress-board'],
    ['#1122 Sitter Sheet', 'b12-1122-pet-sitter-instruction-sheet'],
    ['#1124 Milestones', 'b12-1124-pet-birthday-milestone-calendar'],
  ] as const;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
          <div className="flex items-center gap-2">
            <HeartPulse className="w-4 h-4 text-rose-500" />
            <strong className="text-sm">Overview Scope:</strong>
            <select value={selectedPetId} onChange={(e) => setSelectedPetId(e.target.value)} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium">
              <option value="ALL">All Pets ({pets.length})</option>
              {pets.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.species})</option>)}
            </select>
          </div>
          {onOpenTool && (
            <button type="button" onClick={() => onOpenTool('b12-1101-pet-profile-manager')} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Pet</button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          {summaryCards.map(([label, val, targetId]) => (
            <button key={label} type="button" onClick={() => onOpenTool?.(targetId)} className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-blue-400 transition-colors">
              <div className="text-slate-500">{label}</div>
              <div className="text-xl font-bold mt-1">{val}</div>
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm flex items-center gap-1.5"><CheckSquare className="w-4 h-4 text-blue-600" /> Quick Launch Pet Care Tools</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {quickTools.map(([label, id]) => (
              <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left font-medium">
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch12PetPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b12-1114': return <PetTrainingLogTool {...props} />;
    case 'b12-1115': return <PetTrainingProgressBoardTool {...props} />;
    case 'b12-1116': return <PetBehaviourJournalTool {...props} />;
    case 'b12-1117': return <PetSleepJournalTool {...props} />;
    case 'b12-1118': return <PetWaterIntakeLogTool {...props} />;
    case 'b12-1119': return <PetToyAccessoryRegisterTool {...props} />;
    case 'b12-1120': return <PetInsuranceRecordManagerTool {...props} />;
    case 'b12-1121': return <PetBoardingPlannerTool {...props} />;
    case 'b12-1122': return <PetSitterInstructionSheetTool {...props} />;
    case 'b12-1123': return <PetTravelDocumentCheckerTool {...props} />;
    case 'b12-1124': return <PetBirthdayMilestoneCalendarTool {...props} />;
    case 'b12-1125': return <PetCareDashboardTool {...props} />;
    default: return null;
  }
}
