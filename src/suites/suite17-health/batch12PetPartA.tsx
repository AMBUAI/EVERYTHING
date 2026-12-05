import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle, CalendarPlus, CheckCircle2, Download, FileText, MapPin, Plus, Trash2, Upload,
} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analysePetFoodInventory,
  buildCsv,
  buildSimpleIcs,
  computeDurationMinutesHm,
  computeNextDueDateYmd,
  convertPetWeight,
  createSharedReminder,
  exportSimpleStructuredPdf,
  loadPetProfiles,
  makeB12Id,
  pushSharedExpense,
  readFileAsDataUrlSafe,
  summarizePetFoodExpenses,
  todayYmd,
  type PetDocumentItem,
  type PetExerciseLogItem,
  type PetFeedingScheduleItem,
  type PetFoodExpenseItem,
  type PetFoodInventoryItem,
  type PetGroomingItem,
  type PetHygieneLogItem,
  type PetMedicationItem,
  type PetProfile,
  type PetVaccinationItem,
  type PetVetVisitItem,
  type PetWalkLogItem,
  type PetWeightEntry,
} from './batch12PetEngines';

export const PetSelectorBar: React.FC<{
  pets: PetProfile[];
  selectedPetId: string;
  onSelectPetId: (id: string) => void;
  onOpenTool?: (toolId: string) => void;
}> = ({pets, selectedPetId, onSelectPetId, onOpenTool}) => (
  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-semibold text-slate-600 dark:text-slate-300">Active Pet:</span>
      {pets.length === 0 ? (
        <span className="text-slate-500">No pet profiles yet — create one in Pet Profile Manager (#1101)</span>
      ) : (
        <select
          value={selectedPetId}
          onChange={(e) => onSelectPetId(e.target.value)}
          className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
        >
          <option value="ALL">All Pets ({pets.length})</option>
          {pets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.species}{p.breed ? ` · ${p.breed}` : ''})
            </option>
          ))}
        </select>
      )}
    </div>
    {onOpenTool && (
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onOpenTool('b12-1101-pet-profile-manager')}
          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          Profiles (#1101)
        </button>
        <button
          type="button"
          onClick={() => onOpenTool('b12-1125-pet-care-dashboard')}
          className="px-2.5 py-1 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium"
        >
          Pet Dashboard (#1125)
        </button>
      </div>
    )}
  </div>
);

function usePetProfilesState() {
  const [pets, setPets] = useState<PetProfile[]>([]);
  const [selectedPetId, setSelectedPetId] = useState<string>('ALL');

  const refreshPets = async () => {
    const list = await loadPetProfiles();
    setPets(list);
    setSelectedPetId((prev) => {
      if (prev !== 'ALL' && list.some((p) => p.id === prev)) return prev;
      return list[0]?.id ?? 'ALL';
    });
  };

  useEffect(() => {
    void refreshPets();
  }, []);

  const petName = (id: string) => pets.find((p) => p.id === id)?.name || 'Unassigned Pet';
  return {pets, selectedPetId, setSelectedPetId, refreshPets, petName};
}

// #1101 Pet Profile Manager
const PetProfileManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const [pets, setPets] = useState<PetProfile[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [species, setSpecies] = useState('Dog');
  const [breed, setBreed] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [estimatedAge, setEstimatedAge] = useState('');
  const [colourFeatures, setColourFeatures] = useState('');
  const [adoptionDate, setAdoptionDate] = useState('');
  const [sex, setSex] = useState('Unknown');
  const [microchipId, setMicrochipId] = useState('');
  const [allergies, setAllergies] = useState('');
  const [vetClinic, setVetClinic] = useState('');
  const [vetPhone, setVetPhone] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [err, setErr] = useState('');

  const load = async () => setPets(await loadPetProfiles());
  useEffect(() => { void load(); }, []);

  const clearForm = () => {
    setEditingId(null);
    setName('');
    setSpecies('Dog');
    setBreed('');
    setBirthDate('');
    setEstimatedAge('');
    setColourFeatures('');
    setAdoptionDate('');
    setSex('Unknown');
    setMicrochipId('');
    setAllergies('');
    setVetClinic('');
    setVetPhone('');
    setEmergencyContact('');
    setNotes('');
    setPhotoDataUrl('');
    setErr('');
  };

  const handleSave = async () => {
    if (!name.trim() || !species.trim()) {
      setErr('Pet name and species are required.');
      return;
    }
    setErr('');
    const existing = pets.find((p) => p.id === editingId);
    const rec: PetProfile = {
      id: editingId || makeB12Id('pet'),
      kind: 'b12_pet_profile',
      name: name.trim(),
      species: species.trim(),
      breed: breed.trim(),
      birthDate,
      estimatedAge: estimatedAge.trim(),
      colourFeatures: colourFeatures.trim(),
      adoptionDate,
      sex,
      microchipId: microchipId.trim(),
      allergies: allergies.trim(),
      vetClinic: vetClinic.trim(),
      vetPhone: vetPhone.trim(),
      emergencyContact: emergencyContact.trim(),
      notes: notes.trim(),
      photoDataUrl: photoDataUrl || undefined,
      createdAt: existing?.createdAt ?? Date.now(),
    };
    await dbPut('toolState', rec);
    await load();
    clearForm();
    showToast(`Saved profile for ${rec.name}`, 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h2 className="font-bold text-sm">{editingId ? 'Edit Pet Profile' : 'Add Pet Profile'}</h2>
            {onOpenTool && (
              <button type="button" onClick={() => onOpenTool('b12-1125-pet-care-dashboard')} className="px-2.5 py-1 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium">
                Open Pet Care Dashboard (#1125)
              </button>
            )}
          </div>
          {err && <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label>Pet Name *<input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Milo" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Species *<input value={species} onChange={(e) => setSpecies(e.target.value)} placeholder="Dog, Cat, Rabbit, Bird..." className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Breed<input value={breed} onChange={(e) => setBreed(e.target.value)} placeholder="e.g. Golden Retriever" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Birth Date<input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Est. Age (if DOB unknown)<input value={estimatedAge} onChange={(e) => setEstimatedAge(e.target.value)} placeholder="e.g. ~3 years" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Colour &amp; Identifying Features<input value={colourFeatures} onChange={(e) => setColourFeatures(e.target.value)} placeholder="Golden coat, white chest blaze" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Adoption Date<input type="date" value={adoptionDate} onChange={(e) => setAdoptionDate(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Sex
              <select value={sex} onChange={(e) => setSex(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option>Unknown</option><option>Female</option><option>Female (Spayed)</option><option>Male</option><option>Male (Neutered)</option>
              </select>
            </label>
            <label>Microchip ID<input value={microchipId} onChange={(e) => setMicrochipId(e.target.value)} placeholder="15-digit ISO microchip" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Allergies / Sensitivities<input value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="e.g. Chicken, pollen (owner record)" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Veterinarian Clinic<input value={vetClinic} onChange={(e) => setVetClinic(e.target.value)} placeholder="Clinic name" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Vet Phone<input value={vetPhone} onChange={(e) => setVetPhone(e.target.value)} placeholder="+1 555-0144" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Emergency Care Contact<input value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="Name & phone" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Pet Photo (Optional, &lt;2MB)
              <input type="file" accept="image/*" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try { setPhotoDataUrl(await readFileAsDataUrlSafe(f)); } catch (ex) { setErr(ex instanceof Error ? ex.message : 'Photo load error'); }
              }} className="w-full mt-1 text-[11px]" />
            </label>
          </div>
          <label className="block">Care Notes<textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="flex gap-2">
            <button type="button" onClick={handleSave} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> {editingId ? 'Update Profile' : 'Save Pet Profile'}</button>
            {editingId && <button type="button" onClick={clearForm} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {pets.length === 0 && <div className="md:col-span-2 p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No pets added yet. Create your first pet profile above.</div>}
          {pets.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex gap-3 items-start">
              {p.photoDataUrl ? (
                <img src={p.photoDataUrl} alt={p.name} className="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700" />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-lg text-slate-500 shrink-0">{p.name.slice(0, 2).toUpperCase()}</div>
              )}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">{p.name}</h3>
                    <div className="text-slate-500">{p.species}{p.breed ? ` · ${p.breed}` : ''} · {p.sex}{p.estimatedAge ? ` · Est. ${p.estimatedAge}` : ''}</div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button type="button" onClick={() => {
                      setEditingId(p.id); setName(p.name); setSpecies(p.species); setBreed(p.breed);
                      setBirthDate(p.birthDate); setEstimatedAge(p.estimatedAge || ''); setColourFeatures(p.colourFeatures || '');
                      setAdoptionDate(p.adoptionDate || ''); setSex(p.sex);
                      setMicrochipId(p.microchipId); setAllergies(p.allergies); setVetClinic(p.vetClinic);
                      setVetPhone(p.vetPhone); setEmergencyContact(p.emergencyContact); setNotes(p.notes);
                      setPhotoDataUrl(p.photoDataUrl || '');
                    }} className="text-blue-600 hover:underline">Edit</button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', p.id); await load(); showToast(`Removed ${p.name}`, 'info'); }} className="text-rose-600 hover:underline">Delete</button>
                  </div>
                </div>
                {p.colourFeatures && <div className="text-slate-600 dark:text-slate-300">Features: {p.colourFeatures}</div>}
                {p.microchipId && <div className="font-mono text-[11px]">Microchip: <strong>{p.microchipId}</strong></div>}
                {p.allergies && <div className="text-amber-700 dark:text-amber-400">Allergies: {p.allergies}</div>}
                {(p.vetClinic || p.vetPhone) && <div className="text-slate-600 dark:text-slate-300">Vet: {p.vetClinic} {p.vetPhone}</div>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1102 Pet Feeding Schedule
const PetFeedingScheduleTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesState();
  const [items, setItems] = useState<PetFeedingScheduleItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mealName, setMealName] = useState('Morning Meal');
  const [timeHm, setTimeHm] = useState('07:30');
  const [foodType, setFoodType] = useState('');
  const [portion, setPortion] = useState('');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const all = await dbGetAll<PetFeedingScheduleItem>('toolState');
    setItems(all.filter((x) => x.kind === 'b12_pet_feeding'));
  };
  useEffect(() => { void load(); }, []);

  const visible = items.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId);
  const today = todayYmd();

  const clearForm = () => {
    setEditingId(null);
    setMealName('Morning Meal');
    setTimeHm('07:30');
    setFoodType('');
    setPortion('');
    setNotes('');
    setErr('');
  };

  const addMeal = async () => {
    if (!mealName.trim() || !foodType.trim() || !portion.trim()) {
      setErr('Enter meal name, food type, and owner-configured portion.');
      return;
    }
    setErr('');
    const existing = items.find((x) => x.id === editingId);
    const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
    const item: PetFeedingScheduleItem = {
      id: editingId || makeB12Id('feed'),
      kind: 'b12_pet_feeding',
      petId: targetPet,
      mealName: mealName.trim(),
      timeHm,
      foodType: foodType.trim(),
      portion: portion.trim(),
      notes: notes.trim(),
      lastFedDate: existing?.lastFedDate,
      history: existing?.history || [],
    };
    await dbPut('toolState', item);
    setItems((p) => (editingId ? p.map((x) => (x.id === item.id ? item : x)) : [item, ...p]));
    clearForm();
    showToast(editingId ? 'Updated feeding schedule' : 'Saved feeding schedule', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Owner-configured feeding schedule only — this app never prescribes veterinary diets or calorie plans. Consult your veterinarian for tailored nutrition guidance.</span>
        </div>
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Meal Schedule' : 'Add Owner-Configured Meal Schedule'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={mealName} onChange={(e) => setMealName(e.target.value)} placeholder="Meal (Morning/Evening)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="time" value={timeHm} onChange={(e) => setTimeHm(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={foodType} onChange={(e) => setFoodType(e.target.value)} placeholder="Food type / brand" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={portion} onChange={(e) => setPortion(e.target.value)} placeholder="Portion (e.g. 150 g)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Instructions (warm water, slow feeder...)" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addMeal} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Schedule' : 'Save Schedule'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="space-y-2">
          {visible.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No feeding schedules recorded yet.</div>}
          {visible.map((m) => {
            const fedToday = m.lastFedDate === today;
            return (
              <div key={m.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-blue-600">{m.timeHm}</span>
                    <strong className="text-sm">{m.mealName}</strong>
                    <span className="text-slate-500">({petName(m.petId)})</span>
                    <span className={`px-2 py-0.5 rounded font-semibold ${fedToday ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                      {fedToday ? 'Fed Today' : 'Pending Today'}
                    </span>
                  </div>
                  <div>{m.foodType} — <strong>{m.portion}</strong>{m.notes ? ` · ${m.notes}` : ''}</div>
                  {m.history.length > 0 && <div className="text-[11px] text-slate-500">Last fed: {m.history[0].dateYmd} at {m.history[0].timeHm} ({m.history.length} total logs)</div>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={async () => {
                    const nowHm = new Date().toTimeString().slice(0, 5);
                    const updated: PetFeedingScheduleItem = {
                      ...m,
                      lastFedDate: today,
                      history: [{dateYmd: today, timeHm: nowHm, note: 'Completed'}, ...m.history].slice(0, 50),
                    };
                    await dbPut('toolState', updated);
                    setItems((p) => p.map((x) => (x.id === updated.id ? updated : x)));
                    showToast(`Marked ${m.mealName} fed`, 'success');
                  }} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-medium flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Mark Fed</button>
                  <button type="button" onClick={async () => {
                    await createSharedReminder({
                      title: `Feed ${petName(m.petId)}: ${m.mealName}`,
                      description: `${m.foodType} (${m.portion})`,
                      date: today,
                      time: m.timeHm,
                      repeat: 'daily',
                    });
                    showToast('Added daily reminder to Reminder Center (#314)', 'success');
                  }} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><CalendarPlus className="w-3.5 h-3.5" /> Reminder</button>
                  <button type="button" onClick={() => {
                    setEditingId(m.id); setSelectedPetId(m.petId); setMealName(m.mealName);
                    setTimeHm(m.timeHm); setFoodType(m.foodType); setPortion(m.portion); setNotes(m.notes);
                  }} className="px-2 py-1.5 text-blue-600 hover:underline">Edit</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', m.id); setItems((p) => p.filter((x) => x.id !== m.id)); }} className="px-2 py-1.5 text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #1103 Pet Food Inventory
const PetFoodInventoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesState();
  const [items, setItems] = useState<PetFoodInventoryItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [brand, setBrand] = useState('');
  const [foodType, setFoodType] = useState('Dry Kibble');
  const [quantity, setQuantity] = useState('2');
  const [unit, setUnit] = useState('bags');
  const [lowThreshold, setLowThreshold] = useState('1');
  const [purchaseDateYmd, setPurchaseDateYmd] = useState(todayYmd);
  const [expiryYmd, setExpiryYmd] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [storageSpot, setStorageSpot] = useState('Pantry');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetFoodInventoryItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b12_pet_food_inv')));
  }, []);

  const visible = items.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId);
  const analysis = useMemo(() => analysePetFoodInventory(visible), [visible]);

  const clearForm = () => {
    setEditingId(null);
    setItemName('');
    setBrand('');
    setFoodType('Dry Kibble');
    setQuantity('2');
    setUnit('bags');
    setLowThreshold('1');
    setPurchaseDateYmd(todayYmd());
    setExpiryYmd('');
    setPurchasePrice('');
    setStorageSpot('Pantry');
    setErr('');
  };

  const addItem = async () => {
    if (!itemName.trim()) {
      setErr('Food item name is required.');
      return;
    }
    setErr('');
    const existing = items.find((x) => x.id === editingId);
    const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
    const rec: PetFoodInventoryItem = {
      id: editingId || makeB12Id('finv'),
      kind: 'b12_pet_food_inv',
      petId: targetPet,
      itemName: itemName.trim(),
      brand: brand.trim(),
      foodType,
      quantity: Math.max(0, Number(quantity) || 0),
      unit: unit.trim() || 'units',
      lowThreshold: Math.max(0, Number(lowThreshold) || 0),
      purchaseDateYmd,
      expiryYmd,
      purchasePrice,
      currency,
      storageSpot: storageSpot.trim(),
    };
    await dbPut('toolState', rec);
    setItems((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
    clearForm();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Total Items</div><div className="text-lg font-bold">{visible.length}</div></div>
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3"><div className="text-rose-700 dark:text-rose-300">Expired</div><div className="text-lg font-bold text-rose-700 dark:text-rose-300">{analysis.expired.length}</div></div>
          <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-3"><div className="text-amber-700 dark:text-amber-300">Expiring &lt;=14d</div><div className="text-lg font-bold text-amber-700 dark:text-amber-300">{analysis.expiringSoon.length}</div></div>
          <div className="rounded-xl border border-orange-200 dark:border-orange-900 bg-orange-50 dark:bg-orange-950/30 p-3"><div className="text-orange-700 dark:text-orange-300">Low Stock</div><div className="text-lg font-bold text-orange-700 dark:text-orange-300">{analysis.lowStock.length}</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Pet Food Stock' : 'Add Pet Food / Treat Stock'}</h3>
            <button type="button" onClick={() => downloadText(buildCsv(['Pet', 'Item', 'Brand', 'Food Type', 'Qty', 'Unit', 'Low Threshold', 'Purchased', 'Expiry', 'Price', 'Currency', 'Storage'], visible.map((it) => [petName(it.petId), it.itemName, it.brand, it.foodType || '', it.quantity, it.unit, it.lowThreshold, it.purchaseDateYmd || '', it.expiryYmd, it.purchasePrice, it.currency, it.storageSpot])), 'pet-food-inventory.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Item name *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Brand" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={foodType} onChange={(e) => setFoodType(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Dry Kibble</option><option>Wet Canned</option><option>Treats</option><option>Raw</option><option>Supplement</option><option>Other</option>
            </select>
            <div className="flex gap-1">
              <input type="number" step="0.5" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="Qty" className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="bags/tins" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <label className="block">Low Threshold<input type="number" step="0.5" value={lowThreshold} onChange={(e) => setLowThreshold(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="block">Purchase Date<input type="date" value={purchaseDateYmd} onChange={(e) => setPurchaseDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="block">Expiry Date<input type="date" value={expiryYmd} onChange={(e) => setExpiryYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="grid grid-cols-2 gap-1">
              <label className="block">Price<input value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} placeholder="32.50" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="block">Curr<input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase" /></label>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <input value={storageSpot} onChange={(e) => setStorageSpot(e.target.value)} placeholder="Storage Location" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addItem} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Item' : 'Add to Inventory'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="space-y-2">
          {visible.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No pet food inventory entries yet.</div>}
          {visible.map((it) => {
            const isExpired = analysis.expired.some((e) => e.id === it.id);
            const isSoon = analysis.expiringSoon.some((e) => e.id === it.id);
            const isLow = it.quantity <= it.lowThreshold;
            return (
              <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap justify-between items-center gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm">{it.itemName}</strong>
                    {it.brand && <span className="text-slate-500">{it.brand}</span>}
                    {it.foodType && <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">{it.foodType}</span>}
                    <span className="text-slate-400">({petName(it.petId)})</span>
                    {isExpired && <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">EXPIRED</span>}
                    {!isExpired && isSoon && <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Expiring Soon</span>}
                    {isLow && <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-semibold">Low Stock</span>}
                  </div>
                  <div className="font-mono text-slate-600 dark:text-slate-300">
                    Qty: <strong>{it.quantity} {it.unit}</strong> (Min {it.lowThreshold}){it.purchaseDateYmd ? ` · Bought: ${it.purchaseDateYmd}` : ''} · Exp: {it.expiryYmd || 'N/A'} · Spot: {it.storageSpot || '—'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={async () => { const u = {...it, quantity: Math.max(0, it.quantity - 1)}; await dbPut('toolState', u); setItems((p) => p.map((x) => (x.id === u.id ? u : x))); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-mono">-1</button>
                  <button type="button" onClick={async () => { const u = {...it, quantity: it.quantity + 1}; await dbPut('toolState', u); setItems((p) => p.map((x) => (x.id === u.id ? u : x))); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-mono">+1</button>
                  <button type="button" onClick={() => {
                    setEditingId(it.id); setSelectedPetId(it.petId); setItemName(it.itemName); setBrand(it.brand);
                    setFoodType(it.foodType || 'Dry Kibble'); setQuantity(String(it.quantity)); setUnit(it.unit);
                    setLowThreshold(String(it.lowThreshold)); setPurchaseDateYmd(it.purchaseDateYmd || '');
                    setExpiryYmd(it.expiryYmd); setPurchasePrice(it.purchasePrice); setCurrency(it.currency);
                    setStorageSpot(it.storageSpot);
                  }} className="px-2 py-1 text-blue-600 hover:underline">Edit</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="px-2 py-1 text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #1104 Pet Food Expense Tracker
const PetFoodExpenseTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesState();
  const [expenses, setExpenses] = useState<PetFoodExpenseItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [vendor, setVendor] = useState('');
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetFoodExpenseItem>('toolState').then((all) => setExpenses(all.filter((x) => x.kind === 'b12_pet_food_exp')));
  }, []);

  const visible = expenses.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId).sort((a, b) => b.dateYmd.localeCompare(a.dateYmd));
  const today = todayYmd();
  const summary = useMemo(() => summarizePetFoodExpenses(visible, today.slice(0, 7), today.slice(0, 4)), [visible, today]);

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setVendor('');
    setItemName('');
    setQuantity('');
    setAmount('');
    setNotes('');
    setErr('');
  };

  const addExpense = async () => {
    const amt = Number(amount);
    if (!itemName.trim() || !Number.isFinite(amt) || amt <= 0) {
      setErr('Enter item description and valid positive purchase amount.');
      return;
    }
    setErr('');
    const existing = expenses.find((x) => x.id === editingId);
    const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
    const rec: PetFoodExpenseItem = {
      id: editingId || makeB12Id('fexp'),
      kind: 'b12_pet_food_exp',
      petId: targetPet,
      dateYmd,
      vendor: vendor.trim(),
      itemName: itemName.trim(),
      quantity: quantity.trim(),
      amount: amt.toFixed(2),
      currency: currency.trim().toUpperCase() || 'USD',
      syncedToExpenses: existing?.syncedToExpenses,
      notes: notes.trim(),
    };
    await dbPut('toolState', rec);
    setExpenses((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
    clearForm();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">This Month ({today.slice(0, 7)})</div><div className="text-base font-bold mt-1">{Object.entries(summary.byCurrencyMonth).map(([c, v]) => `${c} ${v}`).join(' · ') || '0.00'}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">This Year ({today.slice(0, 4)})</div><div className="text-base font-bold mt-1">{Object.entries(summary.byCurrencyYear).map(([c, v]) => `${c} ${v}`).join(' · ') || '0.00'}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">All-Time Total</div><div className="text-base font-bold mt-1">{Object.entries(summary.byCurrencyAll).map(([c, v]) => `${c} ${v}`).join(' · ') || '0.00'}</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Pet Food Purchase' : 'Log Pet Food Purchase'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Food / treat *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="Qty (e.g. 2 bags)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="Store / vendor" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={currency} onChange={(e) => setCurrency(e.target.value)} placeholder="USD" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addExpense} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Purchase' : 'Record Purchase'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Pet', 'Item', 'Quantity', 'Vendor', 'Amount', 'Currency', 'Notes'], visible.map((e) => [e.dateYmd, petName(e.petId), e.itemName, e.quantity || '', e.vendor, e.amount, e.currency, e.notes])), 'pet-food-expenses.csv', 'text/csv;charset=utf-8')} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {visible.length === 0 && <div className="p-4 text-slate-500">No pet food purchases logged yet.</div>}
          {visible.map((e) => (
            <div key={e.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div>
                <span className="font-mono text-slate-400 mr-2">{e.dateYmd}</span>
                <strong>{e.itemName}</strong>{e.quantity ? ` (${e.quantity})` : ''} · {petName(e.petId)} · <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{e.currency} {e.amount}</span>
                {e.vendor && <span className="text-slate-500"> · {e.vendor}</span>}
              </div>
              <div className="flex gap-2">
                {!e.syncedToExpenses ? (
                  <button type="button" onClick={async () => {
                    await pushSharedExpense({dateYmd: e.dateYmd, category: 'Pet Care', amount: Number(e.amount), description: `${petName(e.petId)} Food: ${e.itemName}`});
                    const u = {...e, syncedToExpenses: true};
                    await dbPut('toolState', u);
                    setExpenses((p) => p.map((x) => (x.id === u.id ? u : x)));
                    showToast('Synced to Expenses Tracker (#448)', 'success');
                  }} className="text-blue-600 hover:underline">Push to Expenses (#448)</button>
                ) : <span className="text-emerald-600 font-medium">Synced (#448)</span>}
                <button type="button" onClick={() => {
                  setEditingId(e.id); setSelectedPetId(e.petId); setDateYmd(e.dateYmd); setVendor(e.vendor);
                  setItemName(e.itemName); setQuantity(e.quantity || ''); setAmount(e.amount);
                  setCurrency(e.currency); setNotes(e.notes);
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', e.id); setExpenses((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1105 Pet Weight Journal
const PetWeightJournalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesState();
  const [entries, setEntries] = useState<PetWeightEntry[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [weight, setWeight] = useState('');
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetWeightEntry>('toolState').then((all) => setEntries(all.filter((x) => x.kind === 'b12_pet_weight')));
  }, []);

  const visible = entries
    .filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId)
    .sort((a, b) => a.dateYmd.localeCompare(b.dateYmd));

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setWeight('');
    setNotes('');
    setErr('');
  };

  const addWeight = async () => {
    const w = Number(weight);
    if (!Number.isFinite(w) || w <= 0) {
      setErr('Enter a valid positive weight.');
      return;
    }
    setErr('');
    const existing = entries.find((x) => x.id === editingId);
    const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
    const rec: PetWeightEntry = {id: editingId || makeB12Id('pwt'), kind: 'b12_pet_weight', petId: targetPet, dateYmd, weight: w, unit, notes: notes.trim()};
    await dbPut('toolState', rec);
    setEntries((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [...p, rec]));
    clearForm();
  };

  const chartPoints = visible.map((e) => ({...e, kg: convertPetWeight(e.weight, e.unit, 'kg')}));
  const minKg = chartPoints.length ? Math.min(...chartPoints.map((c) => c.kg)) : 0;
  const maxKg = chartPoints.length ? Math.max(...chartPoints.map((c) => c.kg)) : 10;
  const spanKg = Math.max(0.5, maxKg - minKg);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Informational weight record keeping only — not a diagnostic health assessment. Consult a veterinarian for ideal body condition targets.
        </div>
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Weight Entry' : 'Record Weight Entry'}</h3>
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Pet', 'Weight', 'Unit', 'Normalized kg', 'Normalized lb', 'Notes'], visible.map((e) => [e.dateYmd, petName(e.petId), e.weight, e.unit, convertPetWeight(e.weight, e.unit, 'kg'), convertPetWeight(e.weight, e.unit, 'lb'), e.notes])), 'pet-weight-journal.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="flex gap-1">
              <input type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="Weight *" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={unit} onChange={(e) => setUnit(e.target.value as 'kg' | 'lb')} className="w-16 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="kg">kg</option><option value="lb">lb</option></select>
            </div>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Scale / context note" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1.5">
              <button type="button" onClick={addWeight} className="flex-1 h-9 px-3 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update' : 'Add Weight'}</button>
              {editingId && <button type="button" onClick={clearForm} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
            </div>
          </div>
        </div>

        {chartPoints.length >= 2 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="font-bold text-sm mb-2">Weight Trend (kg normalized)</div>
            <svg viewBox="0 0 500 130" className="w-full h-36">
              <polyline
                fill="none"
                stroke="#2563eb"
                strokeWidth="2.5"
                points={chartPoints.map((pt, idx) => {
                  const x = 30 + (idx / (chartPoints.length - 1)) * 440;
                  const y = 105 - ((pt.kg - minKg) / spanKg) * 80;
                  return `${x},${y}`;
                }).join(' ')}
              />
              {chartPoints.map((pt, idx) => {
                const x = 30 + (idx / (chartPoints.length - 1)) * 440;
                const y = 105 - ((pt.kg - minKg) / spanKg) * 80;
                return (
                  <g key={pt.id}>
                    <circle cx={x} cy={y} r="3.5" fill="#2563eb" />
                    <text x={x} y={y - 7} fontSize="8" textAnchor="middle" fill="currentColor">{pt.kg}kg</text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {visible.length === 0 && <div className="p-4 text-slate-500">No weight entries logged yet.</div>}
          {[...visible].reverse().map((e) => (
            <div key={e.id} className="p-3 flex justify-between items-center gap-2">
              <div className="font-mono">
                <span className="text-slate-400 mr-2">{e.dateYmd}</span>
                <strong>{e.weight} {e.unit}</strong> ({convertPetWeight(e.weight, e.unit, 'kg')} kg / {convertPetWeight(e.weight, e.unit, 'lb')} lb)
                <span className="font-sans text-slate-500 ml-2">· {petName(e.petId)}{e.notes ? ` · ${e.notes}` : ''}</span>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setEditingId(e.id); setSelectedPetId(e.petId); setDateYmd(e.dateYmd); setWeight(String(e.weight)); setUnit(e.unit); setNotes(e.notes); }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', e.id); setEntries((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1106 Pet Vaccination Record
const PetVaccinationRecordTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesState();
  const [records, setRecords] = useState<PetVaccinationItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [vaccineName, setVaccineName] = useState('');
  const [administeredYmd, setAdministeredYmd] = useState(todayYmd);
  const [nextDueYmd, setNextDueYmd] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [clinic, setClinic] = useState('');
  const [sourceStatus, setSourceStatus] = useState<'Owner-Entered' | 'Vet-Provided'>('Owner-Entered');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetVaccinationItem>('toolState').then((all) => setRecords(all.filter((x) => x.kind === 'b12_pet_vaccine')));
  }, []);

  const visible = records.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId).sort((a, b) => b.administeredYmd.localeCompare(a.administeredYmd));

  const clearForm = () => {
    setEditingId(null);
    setVaccineName('');
    setAdministeredYmd(todayYmd());
    setNextDueYmd('');
    setBatchNumber('');
    setClinic('');
    setSourceStatus('Owner-Entered');
    setAttachmentName('');
    setAttachmentDataUrl('');
    setNotes('');
    setErr('');
  };

  const addVaccine = async () => {
    if (!vaccineName.trim() || !administeredYmd) {
      setErr('Vaccine name and administration date are required.');
      return;
    }
    setErr('');
    const existing = records.find((x) => x.id === editingId);
    const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
    const rec: PetVaccinationItem = {
      id: editingId || makeB12Id('vac'),
      kind: 'b12_pet_vaccine',
      petId: targetPet,
      vaccineName: vaccineName.trim(),
      administeredYmd,
      nextDueYmd,
      batchNumber: batchNumber.trim(),
      clinic: clinic.trim(),
      sourceStatus,
      attachmentName: attachmentName || undefined,
      attachmentDataUrl: attachmentDataUrl || undefined,
      notes: notes.trim(),
    };
    await dbPut('toolState', rec);
    setRecords((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
    clearForm();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Vaccination Record' : 'Add Vaccination Record'}</h3>
            <div className="flex gap-1.5">
              <button type="button" onClick={async () => {
                const bytes = await exportSimpleStructuredPdf(
                  'PET VACCINATION RECORD',
                  `Generated ${todayYmd()} · Owner-archived records`,
                  visible.map((v) => ({
                    heading: `${petName(v.petId)} — ${v.vaccineName} [${v.sourceStatus}]`,
                    lines: [
                      `Administered: ${v.administeredYmd} | Next Due: ${v.nextDueYmd || 'None recorded'}`,
                      `Clinic: ${v.clinic || 'N/A'} | Batch/Lot: ${v.batchNumber || 'N/A'}`,
                      v.notes ? `Notes: ${v.notes}` : 'Notes: None',
                    ],
                  }))
                );
                downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'pet-vaccinations.pdf');
              }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export PDF</button>
              <button type="button" onClick={() => downloadText(buildCsv(['Pet', 'Vaccine', 'Status', 'Given', 'Next Due', 'Batch', 'Clinic', 'Notes'], visible.map((v) => [petName(v.petId), v.vaccineName, v.sourceStatus, v.administeredYmd, v.nextDueYmd, v.batchNumber, v.clinic, v.notes])), 'pet-vaccinations.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
            </div>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={vaccineName} onChange={(e) => setVaccineName(e.target.value)} placeholder="Vaccine name (e.g. Rabies, DHPP) *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <label className="block">Administered<input type="date" value={administeredYmd} onChange={(e) => setAdministeredYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="block">Next Due Date<input type="date" value={nextDueYmd} onChange={(e) => setNextDueYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="Batch / Lot number" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={clinic} onChange={(e) => setClinic(e.target.value)} placeholder="Veterinary clinic" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={sourceStatus} onChange={(e) => setSourceStatus(e.target.value as PetVaccinationItem['sourceStatus'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="Owner-Entered">Owner-Entered Record</option>
              <option value="Vet-Provided">Vet-Provided Certificate Attached</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" /> {attachmentName || 'Attach Certificate (PDF/Image)'}
              <input type="file" accept="image/*,.pdf" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  setAttachmentDataUrl(await readFileAsDataUrlSafe(f));
                  setAttachmentName(f.name);
                  setSourceStatus('Vet-Provided');
                } catch (ex) { setErr(ex instanceof Error ? ex.message : 'File too large'); }
              }} />
            </label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addVaccine} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Record' : 'Save Record'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="space-y-2">
          {visible.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No vaccination records stored yet.</div>}
          {visible.map((v) => (
            <div key={v.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-sm">{v.vaccineName}</strong>
                  <span className="text-slate-500">({petName(v.petId)})</span>
                  <span className={`px-2 py-0.5 rounded font-semibold text-[11px] ${v.sourceStatus === 'Vet-Provided' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                    {v.sourceStatus}
                  </span>
                </div>
                <div className="font-mono text-slate-600 dark:text-slate-300">
                  Given: {v.administeredYmd} · Next Due: <strong>{v.nextDueYmd || 'N/A'}</strong>{v.batchNumber ? ` · Lot: ${v.batchNumber}` : ''}{v.clinic ? ` · ${v.clinic}` : ''}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {v.attachmentDataUrl && (
                  <a href={v.attachmentDataUrl} download={v.attachmentName || 'certificate'} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-blue-600">Download Cert</a>
                )}
                {v.nextDueYmd && (
                  <button type="button" onClick={async () => {
                    await createSharedReminder({
                      title: `${petName(v.petId)} Vaccine Due: ${v.vaccineName}`,
                      description: `Clinic: ${v.clinic || 'Vet'}`,
                      date: v.nextDueYmd,
                      time: '09:00',
                    });
                    showToast('Vaccine due reminder saved (#314)', 'success');
                  }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><CalendarPlus className="w-3.5 h-3.5" /> Reminder</button>
                )}
                <button type="button" onClick={() => {
                  setEditingId(v.id); setSelectedPetId(v.petId); setVaccineName(v.vaccineName);
                  setAdministeredYmd(v.administeredYmd); setNextDueYmd(v.nextDueYmd);
                  setBatchNumber(v.batchNumber); setClinic(v.clinic); setSourceStatus(v.sourceStatus);
                  setAttachmentName(v.attachmentName || ''); setAttachmentDataUrl(v.attachmentDataUrl || ''); setNotes(v.notes);
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', v.id); setRecords((p) => p.filter((x) => x.id !== v.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1107 Pet Medication Schedule
const PetMedicationScheduleTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesState();
  const [meds, setMeds] = useState<PetMedicationItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [medName, setMedName] = useState('');
  const [prescribedInstruction, setPrescribedInstruction] = useState('');
  const [scheduleTimeHm, setScheduleTimeHm] = useState('08:00');
  const [startYmd, setStartYmd] = useState(todayYmd);
  const [endYmd, setEndYmd] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetMedicationItem>('toolState').then((all) => setMeds(all.filter((x) => x.kind === 'b12_pet_med')));
  }, []);

  const visible = meds.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId);

  const clearForm = () => {
    setEditingId(null);
    setMedName('');
    setPrescribedInstruction('');
    setScheduleTimeHm('08:00');
    setStartYmd(todayYmd());
    setEndYmd('');
    setErr('');
  };

  const addMed = async () => {
    if (!medName.trim() || !prescribedInstruction.trim()) {
      setErr('Medication name and veterinarian-prescribed instruction note are required.');
      return;
    }
    setErr('');
    const existing = meds.find((x) => x.id === editingId);
    const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
    const rec: PetMedicationItem = {
      id: editingId || makeB12Id('med'),
      kind: 'b12_pet_med',
      petId: targetPet,
      medName: medName.trim(),
      prescribedInstruction: prescribedInstruction.trim(),
      scheduleTimeHm,
      startYmd,
      endYmd,
      active: existing?.active ?? true,
      adminLog: existing?.adminLog || [],
    };
    await dbPut('toolState', rec);
    setMeds((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
    clearForm();
  };

  const logDose = async (m: PetMedicationItem, status: 'Given' | 'Missed') => {
    const updated: PetMedicationItem = {
      ...m,
      adminLog: [{timestampIso: new Date().toISOString().slice(0, 16).replace('T', ' '), status, note: ''}, ...m.adminLog].slice(0, 60),
    };
    await dbPut('toolState', updated);
    setMeds((p) => p.map((x) => (x.id === updated.id ? updated : x)));
    showToast(`Logged ${status} for ${m.medName}`, status === 'Given' ? 'success' : 'info');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 flex items-start gap-2 text-rose-900 dark:text-rose-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Veterinary safety boundary: Enter exact veterinarian-prescribed instructions only. This tool never calculates, alters, or recommends animal medication dosages.</span>
        </div>
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Medication Schedule' : 'Add Medication Schedule'}</h3>
            <div className="flex gap-1.5">
              <button type="button" onClick={async () => {
                const bytes = await exportSimpleStructuredPdf(
                  'PET MEDICATION LOG',
                  `Generated ${todayYmd()} · Vet-prescribed schedule archive`,
                  visible.map((m) => ({
                    heading: `${petName(m.petId)} — ${m.medName} (${m.scheduleTimeHm})`,
                    lines: [
                      `Prescribed Instruction: ${m.prescribedInstruction}`,
                      `Window: ${m.startYmd || 'N/A'} to ${m.endYmd || 'Ongoing'}`,
                      `Recent Log: ${m.adminLog.slice(0, 8).map((l) => `${l.status} @ ${l.timestampIso}`).join('; ') || 'No doses logged'}`,
                    ],
                  }))
                );
                downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'pet-medications.pdf');
              }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF</button>
              <button type="button" onClick={() => downloadText(buildCsv(['Pet', 'Medication', 'Vet Instruction', 'Time', 'Start', 'End', 'Dose Log Count'], visible.map((m) => [petName(m.petId), m.medName, m.prescribedInstruction, m.scheduleTimeHm, m.startYmd, m.endYmd, m.adminLog.length])), 'pet-medications.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">CSV</button>
            </div>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={medName} onChange={(e) => setMedName(e.target.value)} placeholder="Medication name *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={prescribedInstruction} onChange={(e) => setPrescribedInstruction(e.target.value)} placeholder="Vet instruction (e.g. 1 tablet w/ food) *" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <label>Daily Time<input type="time" value={scheduleTimeHm} onChange={(e) => setScheduleTimeHm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Start Date<input type="date" value={startYmd} onChange={(e) => setStartYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>End Date<input type="date" value={endYmd} onChange={(e) => setEndYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={addMed} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Medication' : 'Save Medication'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="space-y-2">
          {visible.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No medication schedules saved.</div>}
          {visible.map((m) => (
            <div key={m.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong className="text-sm">{m.medName}</strong> ({petName(m.petId)}) · <span className="font-mono text-blue-600">{m.scheduleTimeHm}</span>
                  <div className="text-slate-600 dark:text-slate-300">Instruction: <strong>{m.prescribedInstruction}</strong></div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => logDose(m, 'Given')} className="px-3 py-1 rounded bg-emerald-600 text-white font-medium">Log Given</button>
                  <button type="button" onClick={() => logDose(m, 'Missed')} className="px-3 py-1 rounded border border-amber-400 text-amber-700 dark:text-amber-300">Log Missed</button>
                  <button type="button" onClick={async () => {
                    await createSharedReminder({title: `Pet Med (${petName(m.petId)}): ${m.medName}`, description: m.prescribedInstruction, date: m.startYmd || todayYmd(), time: m.scheduleTimeHm, repeat: 'daily'});
                    showToast('Daily med reminder added (#314)', 'success');
                  }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><CalendarPlus className="w-3.5 h-3.5" /> Reminder</button>
                  <button type="button" onClick={() => {
                    setEditingId(m.id); setSelectedPetId(m.petId); setMedName(m.medName);
                    setPrescribedInstruction(m.prescribedInstruction); setScheduleTimeHm(m.scheduleTimeHm);
                    setStartYmd(m.startYmd); setEndYmd(m.endYmd);
                  }} className="text-blue-600 hover:underline px-2">Edit</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', m.id); setMeds((p) => p.filter((x) => x.id !== m.id)); }} className="text-rose-600 px-2">Delete</button>
                </div>
              </div>
              {m.adminLog.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5 font-mono text-[11px]">
                  {m.adminLog.slice(0, 6).map((l, idx) => (
                    <span key={idx} className={`px-2 py-0.5 rounded ${l.status === 'Given' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'}`}>{l.status} · {l.timestampIso}</span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1108 Vet Visit Register
const VetVisitRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesState();
  const [visits, setVisits] = useState<PetVetVisitItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [visitYmd, setVisitYmd] = useState(todayYmd);
  const [clinicName, setClinicName] = useState('');
  const [veterinarian, setVeterinarian] = useState('');
  const [reason, setReason] = useState('');
  const [summary, setSummary] = useState('');
  const [followUpYmd, setFollowUpYmd] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetVetVisitItem>('toolState').then((all) => setVisits(all.filter((x) => x.kind === 'b12_pet_vet')));
  }, []);

  const visible = visits.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId).sort((a, b) => b.visitYmd.localeCompare(a.visitYmd));

  const clearForm = () => {
    setEditingId(null);
    setVisitYmd(todayYmd());
    setClinicName('');
    setVeterinarian('');
    setReason('');
    setSummary('');
    setFollowUpYmd('');
    setAttachmentName('');
    setAttachmentDataUrl('');
    setErr('');
  };

  const addVisit = async () => {
    if (!clinicName.trim() || !reason.trim()) {
      setErr('Clinic name and reason for visit are required.');
      return;
    }
    setErr('');
    const existing = visits.find((x) => x.id === editingId);
    const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
    const rec: PetVetVisitItem = {
      id: editingId || makeB12Id('vet'),
      kind: 'b12_pet_vet',
      petId: targetPet,
      visitYmd,
      clinicName: clinicName.trim(),
      veterinarian: veterinarian.trim(),
      reason: reason.trim(),
      summary: summary.trim(),
      followUpYmd,
      attachmentName: attachmentName || undefined,
      attachmentDataUrl: attachmentDataUrl || undefined,
    };
    await dbPut('toolState', rec);
    setVisits((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
    clearForm();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Veterinary Visit' : 'Log Veterinary Clinic Visit'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <label>Visit Date<input type="date" value={visitYmd} onChange={(e) => setVisitYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Clinic Name *<input value={clinicName} onChange={(e) => setClinicName(e.target.value)} placeholder="Veterinary hospital" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Veterinarian<input value={veterinarian} onChange={(e) => setVeterinarian(e.target.value)} placeholder="Dr. / Vet name" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Reason *<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Annual checkup, dental..." className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Vet visit notes & instructions..." className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5">Follow-up: <input type="date" value={followUpYmd} onChange={(e) => setFollowUpYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" /> {attachmentName || 'Attach Visit Summary'}
              <input type="file" accept="image/*,.pdf" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try { setAttachmentDataUrl(await readFileAsDataUrlSafe(f)); setAttachmentName(f.name); } catch (ex) { setErr(ex instanceof Error ? ex.message : 'File error'); }
              }} />
            </label>
            <button type="button" onClick={addVisit} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Visit' : 'Save Visit'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="space-y-2">
          {visible.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No veterinary visits recorded yet.</div>}
          {visible.map((v) => (
            <div key={v.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-start gap-2">
              <div className="space-y-1">
                <div><span className="font-mono text-slate-400 mr-2">{v.visitYmd}</span><strong className="text-sm">{v.reason}</strong> · {v.clinicName}{v.veterinarian ? ` (${v.veterinarian})` : ''} <span className="text-slate-500">({petName(v.petId)})</span></div>
                {v.summary && <p className="text-slate-600 dark:text-slate-300">{v.summary}</p>}
                {v.followUpYmd && <div className="font-mono text-blue-600">Follow-up: {v.followUpYmd}</div>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {v.attachmentDataUrl && <a href={v.attachmentDataUrl} download={v.attachmentName || 'vet-summary'} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-blue-600">Attachment</a>}
                {v.followUpYmd && (
                  <>
                    <button type="button" onClick={() => downloadText(buildSimpleIcs(`Vet Follow-up: ${petName(v.petId)}`, v.followUpYmd, '10:00', `${v.clinicName} - ${v.reason}`), `vet-followup-${v.followUpYmd}.ics`, 'text/calendar;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">.ics</button>
                    <button type="button" onClick={async () => { await createSharedReminder({title: `Vet Follow-up: ${petName(v.petId)}`, description: `${v.clinicName}: ${v.reason}`, date: v.followUpYmd, time: '10:00'}); showToast('Follow-up reminder added (#314)', 'success'); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Reminder</button>
                  </>
                )}
                <button type="button" onClick={() => {
                  setEditingId(v.id); setSelectedPetId(v.petId); setVisitYmd(v.visitYmd); setClinicName(v.clinicName);
                  setVeterinarian(v.veterinarian || ''); setReason(v.reason); setSummary(v.summary);
                  setFollowUpYmd(v.followUpYmd); setAttachmentName(v.attachmentName || ''); setAttachmentDataUrl(v.attachmentDataUrl || '');
                }} className="text-blue-600 hover:underline px-2">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', v.id); setVisits((p) => p.filter((x) => x.id !== v.id)); }} className="text-rose-600 hover:underline px-2">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1109 Pet Health Document Organiser
const PET_DOC_CATEGORIES: PetDocumentItem['category'][] = [
  'Vaccination Certificate', 'Lab Report', 'Prescription', 'Adoption Document',
  'Insurance Document', 'Travel Document', 'Microchip Record', 'Vet Receipt', 'Other',
];

const PetHealthDocOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesState();
  const [docs, setDocs] = useState<PetDocumentItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PetDocumentItem['category']>('Vaccination Certificate');
  const [docDateYmd, setDocDateYmd] = useState(todayYmd);
  const [tags, setTags] = useState('');
  const [notes, setNotes] = useState('');
  const [fileName, setFileName] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [dataUrl, setDataUrl] = useState('');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetDocumentItem>('toolState').then((all) => setDocs(all.filter((x) => x.kind === 'b12_pet_doc')));
  }, []);

  const visible = docs.filter((d) => {
    if (selectedPetId !== 'ALL' && d.petId !== selectedPetId) return false;
    if (catFilter !== 'All' && d.category !== catFilter) return false;
    const q = search.trim().toLowerCase();
    return !q || d.title.toLowerCase().includes(q) || d.tags.toLowerCase().includes(q) || d.fileName.toLowerCase().includes(q);
  });

  const clearForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('Vaccination Certificate');
    setDocDateYmd(todayYmd());
    setTags('');
    setNotes('');
    setFileName('');
    setMimeType('');
    setDataUrl('');
    setErr('');
  };

  const addDoc = async () => {
    if (!title.trim() || !dataUrl) {
      setErr('Document title and local file attachment are required.');
      return;
    }
    setErr('');
    const existing = docs.find((x) => x.id === editingId);
    const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
    const rec: PetDocumentItem = {
      id: editingId || makeB12Id('pdoc'),
      kind: 'b12_pet_doc',
      petId: targetPet,
      title: title.trim(),
      category,
      docDateYmd,
      tags: tags.trim(),
      fileName,
      mimeType,
      dataUrl,
      notes: notes.trim(),
    };
    await dbPut('toolState', rec);
    setDocs((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
    clearForm();
    showToast(editingId ? 'Updated document metadata' : 'Saved pet health document locally', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Pet Document' : 'Add Pet Document'}</h3>
            <button type="button" onClick={() => downloadText(buildCsv(['Title', 'Pet', 'Category', 'Date', 'Tags', 'File', 'Notes'], visible.map((d) => [d.title, petName(d.petId), d.category, d.docDateYmd, d.tags, d.fileName, d.notes])), 'pet-documents-index.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV Index</button>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Document title *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={category} onChange={(e) => setCategory(e.target.value as PetDocumentItem['category'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {PET_DOC_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <input type="date" value={docDateYmd} onChange={(e) => setDocDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Tags (annual, rabies)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" /> {fileName || 'Select File (<2MB) *'}
              <input type="file" accept="image/*,.pdf,.txt" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  setDataUrl(await readFileAsDataUrlSafe(f));
                  setFileName(f.name);
                  setMimeType(f.type || 'application/octet-stream');
                } catch (ex) { setErr(ex instanceof Error ? ex.message : 'File error'); }
              }} />
            </label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addDoc} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Document' : 'Store Document'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search documents or tags..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option>All</option>{PET_DOC_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visible.length === 0 && <div className="md:col-span-2 p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No pet documents match your filter.</div>}
          {visible.map((d) => (
            <div key={d.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-1.5">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="font-bold text-sm flex items-center gap-1.5"><FileText className="w-4 h-4 text-blue-600" /> {d.title}</div>
                  <div className="text-slate-500">{d.category} · {petName(d.petId)} · {d.docDateYmd}</div>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => {
                    fetch(d.dataUrl).then((r) => r.blob()).then((b) => downloadBlob(b, d.fileName || `${d.title}.bin`));
                  }} className="text-blue-600 hover:underline">Download</button>
                  <button type="button" onClick={() => {
                    setEditingId(d.id); setSelectedPetId(d.petId); setTitle(d.title); setCategory(d.category);
                    setDocDateYmd(d.docDateYmd); setTags(d.tags); setNotes(d.notes);
                    setFileName(d.fileName); setMimeType(d.mimeType); setDataUrl(d.dataUrl);
                  }} className="text-blue-600 hover:underline">Edit</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', d.id); setDocs((p) => p.filter((x) => x.id !== d.id)); }} className="text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
              {d.tags && <div className="text-[11px] font-mono text-slate-400">Tags: {d.tags}</div>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1110 Pet Grooming Schedule
const GROOMING_PRESETS = ['Brushing', 'Bath', 'Nail Trim', 'Ear Cleaning', 'Coat Care', 'Haircut / Groomer', 'Custom'];

const PetGroomingScheduleTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesState();
  const [items, setItems] = useState<PetGroomingItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [taskName, setTaskName] = useState('Nail Trim');
  const [customTask, setCustomTask] = useState('');
  const [intervalDays, setIntervalDays] = useState('21');
  const [lastDoneYmd, setLastDoneYmd] = useState(todayYmd);
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetGroomingItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b12_pet_groom')));
  }, []);

  const visible = items.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId);

  const clearForm = () => {
    setEditingId(null);
    setTaskName('Nail Trim');
    setCustomTask('');
    setIntervalDays('21');
    setLastDoneYmd(todayYmd());
    setNotes('');
    setErr('');
  };

  const addRoutine = async () => {
    const finalTask = taskName === 'Custom' ? customTask.trim() : taskName.trim();
    if (!finalTask) {
      setErr('Enter a grooming task name.');
      return;
    }
    setErr('');
    const iv = Math.max(1, Number(intervalDays) || 14);
    const existing = items.find((x) => x.id === editingId);
    const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
    const rec: PetGroomingItem = {
      id: editingId || makeB12Id('grm'),
      kind: 'b12_pet_groom',
      petId: targetPet,
      taskName: finalTask,
      intervalDays: iv,
      lastDoneYmd,
      nextDueYmd: computeNextDueDateYmd(lastDoneYmd, iv),
      history: existing?.history || [lastDoneYmd],
      notes: notes.trim(),
    };
    await dbPut('toolState', rec);
    setItems((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
    clearForm();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Grooming Routine' : 'Add Grooming Routine'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select value={taskName} onChange={(e) => setTaskName(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {GROOMING_PRESETS.map((opt) => <option key={opt}>{opt}</option>)}
            </select>
            {taskName === 'Custom' && (
              <input value={customTask} onChange={(e) => setCustomTask(e.target.value)} placeholder="Custom grooming task *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            )}
            <label>Every (days)<input type="number" min={1} value={intervalDays} onChange={(e) => setIntervalDays(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Last Done<input type="date" value={lastDoneYmd} onChange={(e) => setLastDoneYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="flex items-end gap-1.5">
              <button type="button" onClick={addRoutine} className="flex-1 h-9 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update' : 'Add Routine'}</button>
              {editingId && <button type="button" onClick={clearForm} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
            </div>
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (e.g. shampoo type, groomer preference)" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>

        <div className="space-y-2">
          {visible.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No grooming routines scheduled yet.</div>}
          {visible.map((g) => (
            <div key={g.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <strong className="text-sm">{g.taskName}</strong> ({petName(g.petId)}) · Every {g.intervalDays}d
                <div className="font-mono text-slate-500">Last: {g.lastDoneYmd} · Next Due: <strong className="text-blue-600">{g.nextDueYmd}</strong> ({g.history.length} logged)</div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={async () => {
                  const td = todayYmd();
                  const u: PetGroomingItem = {...g, lastDoneYmd: td, nextDueYmd: computeNextDueDateYmd(td, g.intervalDays), history: [td, ...g.history]};
                  await dbPut('toolState', u);
                  setItems((p) => p.map((x) => (x.id === u.id ? u : x)));
                  showToast(`${g.taskName} marked done today`, 'success');
                }} className="px-3 py-1 rounded bg-emerald-600 text-white font-medium">Done Today</button>
                {g.nextDueYmd && (
                  <>
                    <button type="button" onClick={() => downloadText(buildSimpleIcs(`${petName(g.petId)} ${g.taskName}`, g.nextDueYmd, '10:00', g.notes), `grooming-${g.nextDueYmd}.ics`, 'text/calendar;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">.ics</button>
                    <button type="button" onClick={async () => { await createSharedReminder({title: `Pet Grooming (${petName(g.petId)}): ${g.taskName}`, description: `Every ${g.intervalDays} days`, date: g.nextDueYmd, time: '10:00'}); showToast('Added to Reminder Center (#314)', 'success'); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Reminder</button>
                  </>
                )}
                <button type="button" onClick={() => {
                  setEditingId(g.id); setSelectedPetId(g.petId);
                  if (GROOMING_PRESETS.includes(g.taskName) && g.taskName !== 'Custom') {
                    setTaskName(g.taskName); setCustomTask('');
                  } else {
                    setTaskName('Custom'); setCustomTask(g.taskName);
                  }
                  setIntervalDays(String(g.intervalDays)); setLastDoneYmd(g.lastDoneYmd); setNotes(g.notes);
                }} className="text-blue-600 hover:underline px-2">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', g.id); setItems((p) => p.filter((x) => x.id !== g.id)); }} className="text-rose-600 px-2">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1111 Pet Hygiene Log
const PetHygieneLogTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesState();
  const [logs, setLogs] = useState<PetHygieneLogItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [category, setCategory] = useState('Dental Brushing');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetHygieneLogItem>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b12_pet_hygiene')));
  }, []);

  const visible = logs.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId).sort((a, b) => b.dateYmd.localeCompare(a.dateYmd));

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setCategory('Dental Brushing');
    setNotes('');
    setPhotoDataUrl('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Personal hygiene tracking record only — not a veterinary medical examination or diagnosis.
        </div>
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Hygiene Entry' : 'Log Hygiene Activity'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Dental Brushing</option><option>Coat Check</option><option>Bedding Wash</option><option>Ear Wipe</option><option>Eye Wipe</option><option>Paw Cleaning</option>
            </select>
            <input type="file" accept="image/*" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try { setPhotoDataUrl(await readFileAsDataUrlSafe(f)); } catch (ex) { setErr(ex instanceof Error ? ex.message : 'Photo error'); }
            }} className="text-[11px] pt-1" />
          </div>
          <div className="flex gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Hygiene observation notes..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!dateYmd) { setErr('Date is required.'); return; }
              setErr('');
              const existing = logs.find((x) => x.id === editingId);
              const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
              const rec: PetHygieneLogItem = {id: editingId || makeB12Id('hyg'), kind: 'b12_pet_hygiene', petId: targetPet, dateYmd, category, notes: notes.trim(), photoDataUrl: photoDataUrl || undefined};
              await dbPut('toolState', rec);
              setLogs((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Entry' : 'Log Entry'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="space-y-2">
          {visible.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No hygiene entries logged yet.</div>}
          {visible.map((l) => (
            <div key={l.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center gap-3">
              <div className="flex items-center gap-3">
                {l.photoDataUrl && <img src={l.photoDataUrl} alt={l.category} className="w-12 h-12 rounded object-cover" />}
                <div>
                  <div><span className="font-mono text-slate-400 mr-2">{l.dateYmd}</span><strong>{l.category}</strong> ({petName(l.petId)})</div>
                  {l.notes && <div className="text-slate-500">{l.notes}</div>}
                </div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setEditingId(l.id); setSelectedPetId(l.petId); setDateYmd(l.dateYmd); setCategory(l.category); setNotes(l.notes); setPhotoDataUrl(l.photoDataUrl || ''); }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1112 Pet Exercise Journal
const PetExerciseJournalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesState();
  const [logs, setLogs] = useState<PetExerciseLogItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [timeHm, setTimeHm] = useState('09:00');
  const [activityType, setActivityType] = useState('Fetch / Play');
  const [durationMin, setDurationMin] = useState('30');
  const [distanceKm, setDistanceKm] = useState('');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PetExerciseLogItem>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b12_pet_exercise')));
  }, []);

  const visible = logs.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId).sort((a, b) => b.dateYmd.localeCompare(a.dateYmd));
  const last7TotalMin = useMemo(() => {
    const cutoff = Date.now() - 7 * 86400000;
    return visible.filter((x) => Date.parse(`${x.dateYmd}T12:00:00Z`) >= cutoff).reduce((s, x) => s + x.durationMin, 0);
  }, [visible]);

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setTimeHm('09:00');
    setActivityType('Fetch / Play');
    setDurationMin('30');
    setDistanceKm('');
    setNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">7-Day Activity</div><div className="text-lg font-bold text-blue-600">{last7TotalMin} min</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Sessions Logged</div><div className="text-lg font-bold">{visible.length}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Owner-Measured Dist</div><div className="text-lg font-bold">{visible.reduce((s, x) => s + (x.distanceKm || 0), 0).toFixed(1)} km</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Exercise Session' : 'Log Exercise Session'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="time" value={timeHm} onChange={(e) => setTimeHm(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={activityType} onChange={(e) => setActivityType(e.target.value)} placeholder="Play, Agility, Swim... *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={1} value={durationMin} onChange={(e) => setDurationMin(e.target.value)} placeholder="Minutes *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="number" step="0.1" value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} placeholder="Measured km (opt.)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="flex gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Energy / session notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              const dur = Number(durationMin);
              if (!activityType.trim() || !Number.isFinite(dur) || dur <= 0) { setErr('Activity type and valid duration are required.'); return; }
              setErr('');
              const existing = logs.find((x) => x.id === editingId);
              const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
              const rec: PetExerciseLogItem = {id: editingId || makeB12Id('ex'), kind: 'b12_pet_exercise', petId: targetPet, dateYmd, timeHm, activityType: activityType.trim(), durationMin: Math.max(1, dur), distanceKm: distanceKm ? Number(distanceKm) : undefined, notes: notes.trim()};
              await dbPut('toolState', rec);
              setLogs((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Session' : 'Save Session'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {visible.length === 0 && <div className="p-6 text-center text-slate-500">No exercise sessions recorded yet. Log play, swim, or agility sessions above.</div>}
          {visible.map((e) => (
            <div key={e.id} className="p-3 flex justify-between items-center gap-2">
              <div><span className="font-mono text-slate-400 mr-2">{e.dateYmd}{e.timeHm ? ` ${e.timeHm}` : ''}</span><strong>{e.activityType}</strong> ({petName(e.petId)}) · <span className="font-mono">{e.durationMin} min{e.distanceKm ? ` · ${e.distanceKm} km [Owner-Measured]` : ''}</span>{e.notes ? ` · ${e.notes}` : ''}</div>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setEditingId(e.id); setSelectedPetId(e.petId); setDateYmd(e.dateYmd); setTimeHm(e.timeHm || '09:00'); setActivityType(e.activityType); setDurationMin(String(e.durationMin)); setDistanceKm(e.distanceKm != null ? String(e.distanceKm) : ''); setNotes(e.notes); }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', e.id); setLogs((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1113 Pet Walk Journal
const PetWalkJournalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const {pets, selectedPetId, setSelectedPetId, petName} = usePetProfilesState();
  const [walks, setWalks] = useState<PetWalkLogItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [startHm, setStartHm] = useState('07:30');
  const [endHm, setEndHm] = useState('08:05');
  const [distanceKm, setDistanceKm] = useState('2.4');
  const [routeNotes, setRouteNotes] = useState('');
  const [gpsLabel, setGpsLabel] = useState('');
  const [weatherNote, setWeatherNote] = useState('');
  const [behaviourNote, setBehaviourNote] = useState('');
  const [gpsBusy, setGpsBusy] = useState(false);

  useEffect(() => {
    dbGetAll<PetWalkLogItem>('toolState').then((all) => setWalks(all.filter((x) => x.kind === 'b12_pet_walk')));
  }, []);

  const visible = walks.filter((x) => selectedPetId === 'ALL' || x.petId === selectedPetId).sort((a, b) => b.dateYmd.localeCompare(a.dateYmd));
  const durationMin = computeDurationMinutesHm(startHm, endHm);

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setStartHm('07:30');
    setEndHm('08:05');
    setDistanceKm('2.4');
    setRouteNotes('');
    setGpsLabel('');
    setWeatherNote('');
    setBehaviourNote('');
  };

  const captureOptionalGps = () => {
    if (!navigator.geolocation) {
      showToast('Browser geolocation is unavailable on this device.', 'error');
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsBusy(false);
        setGpsLabel(`${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
        showToast('Captured optional GPS pin', 'success');
      },
      (err) => {
        setGpsBusy(false);
        showToast(`Location unavailable: ${err.message}`, 'error');
      },
      {timeout: 8000}
    );
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <PetSelectorBar pets={pets} selectedPetId={selectedPetId} onSelectPetId={setSelectedPetId} onOpenTool={onOpenTool} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Walk Entry' : 'Log Walk'}</h3>
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Pet', 'Start', 'End', 'Duration min', 'Distance km', 'Route Notes', 'Weather', 'Behaviour', 'GPS'], visible.map((w) => [w.dateYmd, petName(w.petId), w.startHm, w.endHm, w.durationMin, w.distanceKm, w.routeNotes || '', w.weatherNote, w.behaviourNote, w.gpsLabel || ''])), 'pet-walks.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Start<input type="time" value={startHm} onChange={(e) => setStartHm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>End ({durationMin} min)<input type="time" value={endHm} onChange={(e) => setEndHm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Distance (km, optional)<input type="number" step="0.1" value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={routeNotes} onChange={(e) => setRouteNotes(e.target.value)} placeholder="Route notes (park loop, trail...)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={weatherNote} onChange={(e) => setWeatherNote(e.target.value)} placeholder="Weather note (cool, dry)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={behaviourNote} onChange={(e) => setBehaviourNote(e.target.value)} placeholder="Leash / behaviour notes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1.5">
              <button type="button" onClick={captureOptionalGps} disabled={gpsBusy} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap">
                <MapPin className="w-3.5 h-3.5" /> {gpsBusy ? 'Locating...' : (gpsLabel ? 'Pin Set' : 'Optional GPS')}
              </button>
              <button type="button" onClick={async () => {
                const existing = walks.find((x) => x.id === editingId);
                const targetPet = selectedPetId === 'ALL' ? (existing?.petId || pets[0]?.id || 'default') : selectedPetId;
                const rec: PetWalkLogItem = {id: editingId || makeB12Id('walk'), kind: 'b12_pet_walk', petId: targetPet, dateYmd, startHm, endHm, durationMin, distanceKm: Math.max(0, Number(distanceKm) || 0), routeNotes: routeNotes.trim(), gpsLabel: gpsLabel || undefined, weatherNote: weatherNote.trim(), behaviourNote: behaviourNote.trim()};
                await dbPut('toolState', rec);
                setWalks((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
                clearForm();
              }} className="flex-1 h-9 px-3 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update' : 'Log Walk'}</button>
              {editingId && <button type="button" onClick={clearForm} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {visible.length === 0 && <div className="p-6 text-center text-slate-500">No walks logged yet. Record start/end times, route notes, and optional GPS pin above.</div>}
          {visible.map((w) => (
            <div key={w.id} className="p-3 flex justify-between items-center gap-2">
              <div>
                <div><span className="font-mono text-slate-400 mr-2">{w.dateYmd} ({w.startHm}–{w.endHm})</span><strong>{w.durationMin} min · {w.distanceKm} km</strong> · {petName(w.petId)}</div>
                <div className="text-slate-500">{[w.routeNotes, w.weatherNote, w.behaviourNote, w.gpsLabel ? `GPS: ${w.gpsLabel}` : ''].filter(Boolean).join(' · ')}</div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => {
                  setEditingId(w.id); setSelectedPetId(w.petId); setDateYmd(w.dateYmd); setStartHm(w.startHm);
                  setEndHm(w.endHm); setDistanceKm(String(w.distanceKm)); setRouteNotes(w.routeNotes || '');
                  setGpsLabel(w.gpsLabel || ''); setWeatherNote(w.weatherNote); setBehaviourNote(w.behaviourNote);
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', w.id); setWalks((p) => p.filter((x) => x.id !== w.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch12PetPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b12-1101': return <PetProfileManagerTool {...props} />;
    case 'b12-1102': return <PetFeedingScheduleTool {...props} />;
    case 'b12-1103': return <PetFoodInventoryTool {...props} />;
    case 'b12-1104': return <PetFoodExpenseTrackerTool {...props} />;
    case 'b12-1105': return <PetWeightJournalTool {...props} />;
    case 'b12-1106': return <PetVaccinationRecordTool {...props} />;
    case 'b12-1107': return <PetMedicationScheduleTool {...props} />;
    case 'b12-1108': return <VetVisitRegisterTool {...props} />;
    case 'b12-1109': return <PetHealthDocOrganiserTool {...props} />;
    case 'b12-1110': return <PetGroomingScheduleTool {...props} />;
    case 'b12-1111': return <PetHygieneLogTool {...props} />;
    case 'b12-1112': return <PetExerciseJournalTool {...props} />;
    case 'b12-1113': return <PetWalkJournalTool {...props} />;
    default: return null;
  }
}
