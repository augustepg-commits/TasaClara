import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Minus,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  CalculationRecord,
  CurrencyCode,
  ExchangeRates,
  NumberFormatMode,
  PagoMovilInfo,
  RateKey,
} from '../types/rates';
import {
  formatBs,
  formatCurrency,
  formatNumber,
  formatRate,
  getRateLabel,
  parseAmount,
} from '../utils/format';
import { loadPagoMovil, savePagoMovil } from '../utils/storage';

interface SplitBillViewProps {
  rates: ExchangeRates;
  formatMode: NumberFormatMode;
  onSaveRecord: (record: CalculationRecord) => void;
  onNotify: (msg: string) => void;
}

interface Friend {
  id: string;
  name: string;
  paid: boolean;
}

interface DishItem {
  id: string;
  name: string;
  price: number;
  assignedTo: 'all' | string; // 'all' = shared equally among all friends
}

const TIP_PRESETS = [0, 10, 15];
const PEOPLE_PRESETS = [2, 3, 4, 5, 6, 8];

export function SplitBillView({
  rates,
  formatMode,
  onSaveRecord,
  onNotify,
}: SplitBillViewProps) {
  const [splitMode, setSplitMode] = useState<'equal' | 'itemized'>('equal');
  const [billTitle, setBillTitle] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [billingRate, setBillingRate] = useState<RateKey>('usdBcv');

  // Equal split state
  const [totalInput, setTotalInput] = useState('84');
  const [peopleCount, setPeopleCount] = useState(4);

  // Taxes & tip
  const [tipPercent, setTipPercent] = useState(10);
  const [customTip, setCustomTip] = useState('');
  const [applyIva, setApplyIva] = useState(false);
  const [applyIgtf, setApplyIgtf] = useState(false);

  // Itemized split state
  const [friends, setFriends] = useState<Friend[]>([
    { id: 'f1', name: 'Ana', paid: false },
    { id: 'f2', name: 'Carlos', paid: false },
    { id: 'f3', name: 'Luis', paid: false },
  ]);
  const [newFriendName, setNewFriendName] = useState('');
  const [dishes, setDishes] = useState<DishItem[]>([
    { id: 'd1', name: 'Hamburguesa', price: 14, assignedTo: 'f1' },
    { id: 'd2', name: 'Pasta', price: 16, assignedTo: 'f2' },
    { id: 'd3', name: 'Pizza personal', price: 12, assignedTo: 'f3' },
    { id: 'd4', name: 'Jarra de papelón y entrada', price: 18, assignedTo: 'all' },
  ]);
  const [newDishName, setNewDishName] = useState('');
  const [newDishPrice, setNewDishPrice] = useState('');
  const [newDishAssignee, setNewDishAssignee] = useState<'all' | string>('all');

  // Optional Pago Móvil details
  const [showPagoMovil, setShowPagoMovil] = useState(false);
  const [pagoMovil, setPagoMovil] = useState<PagoMovilInfo>(() => loadPagoMovil());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    savePagoMovil(pagoMovil);
  }, [pagoMovil]);

  const activeTipPct = customTip.trim() !== '' ? Math.max(0, parseAmount(customTip)) : tipPercent;

  const activeRateValue =
    billingRate === 'eurBcv'
      ? rates.eurBcv
      : billingRate === 'usdtVes'
        ? rates.usdtVes
        : rates.usdBcv;

  const toVesFromCurrency = (amount: number): number => {
    if (currency === 'VES') return amount;
    if (currency === 'EUR') return amount * rates.eurBcv;
    if (currency === 'USDT') return amount * rates.usdtVes;
    return amount * rates.usdBcv;
  };

  // Multiplier for IVA + Tip + IGTF applied proportionally
  const taxMultiplier = useMemo(() => {
    const withIva = 1 + (applyIva ? 0.16 : 0);
    const withTip = withIva + activeTipPct / 100;
    const withIgtf = withTip * (1 + (applyIgtf ? 0.03 : 0));
    return {
      withIva,
      tipFactor: activeTipPct / 100,
      withIgtf,
    };
  }, [activeTipPct, applyIgtf, applyIva]);

  // Totals in bill's input currency
  const billSummary = useMemo(() => {
    const base =
      splitMode === 'equal'
        ? parseAmount(totalInput)
        : dishes.reduce((sum, d) => sum + d.price, 0);

    const iva = applyIva ? base * 0.16 : 0;
    const tip = base * (activeTipPct / 100);
    const preIgtf = base + iva + tip;
    const igtf = applyIgtf ? preIgtf * 0.03 : 0;
    const grandTotal = preIgtf + igtf;
    const grandTotalVes = toVesFromCurrency(grandTotal);

    return {
      base,
      iva,
      tip,
      igtf,
      grandTotal,
      grandTotalVes,
      usdBcv: rates.usdBcv > 0 ? grandTotalVes / rates.usdBcv : 0,
      eurBcv: rates.eurBcv > 0 ? grandTotalVes / rates.eurBcv : 0,
      usdt: rates.usdtVes > 0 ? grandTotalVes / rates.usdtVes : 0,
    };
  }, [activeTipPct, applyIgtf, applyIva, currency, dishes, rates, splitMode, totalInput]);

  // Equal per-person share
  const safePeopleCount = Math.max(1, peopleCount);
  const equalShare = useMemo(() => {
    const shareCurrency = billSummary.grandTotal / safePeopleCount;
    const shareVes = billSummary.grandTotalVes / safePeopleCount;
    return {
      amount: shareCurrency,
      ves: shareVes,
      usdBcv: rates.usdBcv > 0 ? shareVes / rates.usdBcv : 0,
      eurBcv: rates.eurBcv > 0 ? shareVes / rates.eurBcv : 0,
      usdt: rates.usdtVes > 0 ? shareVes / rates.usdtVes : 0,
    };
  }, [billSummary.grandTotal, billSummary.grandTotalVes, rates, safePeopleCount]);

  // Itemized per-friend breakdown
  const itemizedBreakdown = useMemo(() => {
    const validFriendIds = new Set(friends.map((f) => f.id));
    const sharedTotal = dishes
      .filter((d) => d.assignedTo === 'all' || !validFriendIds.has(d.assignedTo))
      .reduce((sum, d) => sum + d.price, 0);
    const sharedEach = friends.length > 0 ? sharedTotal / friends.length : 0;

    return friends.map((friend) => {
      const personalBase = dishes
        .filter((d) => d.assignedTo === friend.id)
        .reduce((sum, d) => sum + d.price, 0);
      const baseShare = personalBase + sharedEach;
      const finalShare = baseShare * taxMultiplier.withIgtf;
      const vesShare = toVesFromCurrency(finalShare);
      return {
        friend,
        personalBase,
        sharedEach,
        baseShare,
        extras: finalShare - baseShare,
        finalShare,
        vesShare,
        usdBcv: rates.usdBcv > 0 ? vesShare / rates.usdBcv : 0,
        eurBcv: rates.eurBcv > 0 ? vesShare / rates.eurBcv : 0,
        usdt: rates.usdtVes > 0 ? vesShare / rates.usdtVes : 0,
      };
    });
  }, [currency, dishes, friends, rates, taxMultiplier.withIgtf]);

  const paidFriendsCount = friends.filter((f) => f.paid).length;

  const handleCurrencyChange = (next: CurrencyCode) => {
    setCurrency(next);
    if (next === 'EUR') setBillingRate('eurBcv');
    else if (next === 'USDT') setBillingRate('usdtVes');
    else if (next === 'USD') setBillingRate('usdBcv');
  };

  const handleAddFriend = () => {
    const trimmed = newFriendName.trim();
    if (!trimmed) return;
    const id = `f-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setFriends((prev) => [...prev, { id, name: trimmed, paid: false }]);
    setNewFriendName('');
  };

  const handleRemoveFriend = (id: string) => {
    if (friends.length <= 1) {
      onNotify('Debe haber al menos una persona para dividir.');
      return;
    }
    setFriends((prev) => prev.filter((f) => f.id !== id));
    setDishes((prev) =>
      prev.map((d) => (d.assignedTo === id ? { ...d, assignedTo: 'all' } : d))
    );
    if (newDishAssignee === id) setNewDishAssignee('all');
  };

  const handleAddDish = () => {
    const price = parseAmount(newDishPrice);
    if (price <= 0) {
      onNotify('Ingresa un monto mayor a cero para el consumo.');
      return;
    }
    const id = `d-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setDishes((prev) => [
      ...prev,
      {
        id,
        name: newDishName.trim() || 'Consumo',
        price,
        assignedTo: newDishAssignee,
      },
    ]);
    setNewDishName('');
    setNewDishPrice('');
  };

  const copyText = async (text: string, id: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onNotify(message);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      onNotify('No se pudo copiar al portapapeles.');
    }
  };

  const buildWhatsAppMessage = () => {
    const lines: string[] = [];
    lines.push(billTitle.trim() ? `*${billTitle.trim()}*` : '*División de la cuenta*');

    if (billSummary.base > 0) {
      lines.push(`Subtotal: ${formatCurrency(billSummary.base, currency, formatMode)}`);
    }
    if (applyIva) lines.push(`IVA (16%): ${formatCurrency(billSummary.iva, currency, formatMode)}`);
    if (activeTipPct > 0) {
      lines.push(
        `Servicio/Propina (${formatNumber(activeTipPct, activeTipPct % 1 === 0 ? 0 : 1, formatMode)}%): ${formatCurrency(billSummary.tip, currency, formatMode)}`
      );
    }
    if (applyIgtf) {
      lines.push(`IGTF (3%): ${formatCurrency(billSummary.igtf, currency, formatMode)}`);
    }

    lines.push(
      `Total: ${formatCurrency(billSummary.grandTotal, currency, formatMode)} (${formatBs(billSummary.grandTotalVes, formatMode)})`
    );
    lines.push(`Tasa ${getRateLabel(billingRate)}: ${formatRate(activeRateValue, formatMode)} Bs.`);
    lines.push('');

    if (splitMode === 'equal') {
      lines.push(`*Cada uno (${safePeopleCount} personas):*`);
      lines.push(
        `${formatBs(equalShare.ves, formatMode)} · $${formatNumber(equalShare.usdBcv, 2, formatMode)} BCV · ${formatNumber(equalShare.usdt, 2, formatMode)} USDT`
      );
    } else {
      lines.push('*Detalle por persona:*');
      itemizedBreakdown.forEach((row) => {
        lines.push(
          `• ${row.friend.name}: ${formatBs(row.vesShare, formatMode)} (${formatCurrency(row.finalShare, currency, formatMode)})${row.friend.paid ? ' [Pagó]' : ''}`
        );
      });
    }

    const hasPm = pagoMovil.bank.trim() || pagoMovil.idNumber.trim() || pagoMovil.phone.trim();
    if (hasPm) {
      lines.push('');
      lines.push('*Datos Pago Móvil:*');
      if (pagoMovil.bank.trim()) lines.push(`Banco: ${pagoMovil.bank.trim()}`);
      if (pagoMovil.idNumber.trim()) lines.push(`CI/RIF: ${pagoMovil.idNumber.trim()}`);
      if (pagoMovil.phone.trim()) lines.push(`Tel: ${pagoMovil.phone.trim()}`);
    }

    return lines.join('\n');
  };

  const handleSaveDivision = () => {
    if (billSummary.grandTotalVes <= 0) {
      onNotify('Ingresa el monto de la cuenta antes de guardar.');
      return;
    }

    const count = splitMode === 'equal' ? safePeopleCount : friends.length;
    const details =
      splitMode === 'equal'
        ? `${count} personas · ${formatBs(equalShare.ves, formatMode)} c/u`
        : `${count} personas · Por consumo`;

    const record: CalculationRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      type: 'division',
      concept: billTitle.trim() || 'Cuenta comida',
      inputAmount: billSummary.grandTotal,
      inputCurrency: currency,
      rateKey: billingRate,
      rateUsed: activeRateValue,
      totalVes: billSummary.grandTotalVes,
      totalUsdBcv: billSummary.usdBcv,
      totalEurBcv: billSummary.eurBcv,
      totalUsdt: billSummary.usdt,
      ivaApplied: applyIva,
      igtfApplied: applyIgtf,
      details,
    };
    onSaveRecord(record);
    onNotify('División guardada en el historial.');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Configuration & Items */}
      <div className="lg:col-span-6 bg-white border border-[#DDE2DF] rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#111B18]">
              Dividir cuenta
            </h1>
            <p className="mt-1 text-sm text-[#50605A]">
              Calcula cuánto le toca a cada amigo en bolívares, dólares, euros o USDT.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#EFF2F0] rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setSplitMode('equal')}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                splitMode === 'equal'
                  ? 'bg-white text-[#111B18] shadow-xs'
                  : 'text-[#50605A] hover:text-[#111B18]'
              }`}
            >
              Partes iguales
            </button>
            <button
              type="button"
              onClick={() => setSplitMode('itemized')}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                splitMode === 'itemized'
                  ? 'bg-white text-[#111B18] shadow-xs'
                  : 'text-[#50605A] hover:text-[#111B18]'
              }`}
            >
              Por consumo
            </button>
          </div>
        </div>

        {/* Bill title & Currency */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="split-title" className="block text-xs font-medium text-[#50605A]">
              Nombre o lugar (opcional)
            </label>
            <input
              id="split-title"
              type="text"
              value={billTitle}
              onChange={(e) => setBillTitle(e.target.value)}
              placeholder="Ej. Cena viernes, pizzería, birras..."
              className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-[#DDE2DF] rounded-lg text-[#111B18] placeholder:text-[#6E7E78] focus:border-[#0F6B4D] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="split-currency" className="block text-xs font-medium text-[#50605A]">
              Moneda menú
            </label>
            <select
              id="split-currency"
              value={currency}
              onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
              className="w-full px-3 py-2.5 min-h-[42px] text-sm font-medium bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg text-[#111B18] focus:bg-white focus:border-[#0F6B4D] focus:outline-none"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="USDT">USDT</option>
              <option value="VES">Bolívares (Bs.)</option>
            </select>
          </div>
        </div>

        {splitMode === 'equal' ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="split-total" className="block text-xs font-medium text-[#50605A]">
                Subtotal de la cuenta
              </label>
              <input
                id="split-total"
                type="text"
                inputMode="decimal"
                value={totalInput}
                onChange={(e) => setTotalInput(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
                placeholder="0,00"
                className="w-full px-4 py-3 min-h-[54px] text-3xl font-mono font-semibold tabular-nums bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg text-[#111B18] focus:bg-white focus:border-[#0F6B4D] focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#50605A]">
                Cantidad de personas
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center border border-[#DDE2DF] rounded-lg overflow-hidden bg-white">
                  <button
                    type="button"
                    onClick={() => setPeopleCount((c) => Math.max(1, c - 1))}
                    aria-label="Restar una persona"
                    className="p-2.5 min-w-[42px] min-h-[42px] flex items-center justify-center hover:bg-[#EFF2F0] text-[#111B18] cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-4 text-lg font-mono font-semibold tabular-nums text-[#111B18] min-w-[52px] text-center">
                    {safePeopleCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPeopleCount((c) => Math.min(50, c + 1))}
                    aria-label="Sumar una persona"
                    className="p-2.5 min-w-[42px] min-h-[42px] flex items-center justify-center hover:bg-[#EFF2F0] text-[#111B18] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {PEOPLE_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPeopleCount(n)}
                      className={`px-3 py-2 min-h-[38px] text-xs font-mono font-medium rounded-md border cursor-pointer transition-colors ${
                        safePeopleCount === n
                          ? 'bg-[#E9F3EF] border-[#0F6B4D]/40 text-[#0F6B4D]'
                          : 'bg-[#F6F7F6] border-[#DDE2DF] text-[#50605A] hover:text-[#111B18]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Friends list */}
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#50605A]">
                Amigos en la mesa ({friends.length})
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFriendName}
                  onChange={(e) => setNewFriendName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddFriend();
                  }}
                  placeholder="Agregar nombre (ej. María)"
                  className="flex-1 px-3 py-2 min-h-[40px] text-sm bg-white border border-[#DDE2DF] rounded-lg focus:border-[#0F6B4D] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddFriend}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-sm font-medium text-[#0F6B4D] bg-[#E9F3EF] hover:bg-[#dcebe4] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Añadir</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {friends.map((f) => (
                  <span
                    key={f.id}
                    className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 text-xs font-medium text-[#111B18] bg-[#F6F7F6] border border-[#DDE2DF] rounded-md"
                  >
                    <span>{f.name}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFriend(f.id)}
                      aria-label={`Quitar a ${f.name}`}
                      className="p-0.5 text-[#6E7E78] hover:text-[#B42318] rounded cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Add Dish */}
            <div className="space-y-2 pt-3 border-t border-[#EFF2F0]">
              <span className="block text-xs font-medium text-[#50605A]">
                Agregar plato o bebida
              </span>
              <div className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newDishName}
                  onChange={(e) => setNewDishName(e.target.value)}
                  placeholder="Descripción"
                  className="col-span-12 sm:col-span-5 px-3 py-2 min-h-[40px] text-sm bg-white border border-[#DDE2DF] rounded-lg focus:border-[#0F6B4D] focus:outline-none"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={newDishPrice}
                  onChange={(e) => setNewDishPrice(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddDish();
                  }}
                  placeholder={`Precio (${currency === 'VES' ? 'Bs.' : currency})`}
                  className="col-span-6 sm:col-span-3 px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums bg-white border border-[#DDE2DF] rounded-lg focus:border-[#0F6B4D] focus:outline-none"
                />
                <select
                  value={newDishAssignee}
                  onChange={(e) => setNewDishAssignee(e.target.value)}
                  aria-label="Asignar a"
                  className="col-span-6 sm:col-span-4 px-2.5 py-2 min-h-[40px] text-xs font-medium bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg focus:border-[#0F6B4D] focus:outline-none"
                >
                  <option value="all">Compartido (todos)</option>
                  {friends.map((f) => (
                    <option key={f.id} value={f.id}>
                      Solo {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleAddDish}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 min-h-[40px] text-sm font-medium text-[#0F6B4D] bg-[#E9F3EF] hover:bg-[#dcebe4] rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Agregar consumo</span>
              </button>
            </div>

            {/* Dish list */}
            {dishes.length > 0 && (
              <div className="border border-[#DDE2DF] rounded-lg overflow-hidden divide-y divide-[#DDE2DF] max-h-60 overflow-y-auto">
                {dishes.map((d) => {
                  const ownerName =
                    d.assignedTo === 'all'
                      ? 'Compartido'
                      : friends.find((f) => f.id === d.assignedTo)?.name || 'Compartido';
                  return (
                    <div
                      key={d.id}
                      className="px-3.5 py-2 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#111B18] truncate">{d.name}</div>
                        <div className="text-xs text-[#6E7E78]">{ownerName}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-medium tabular-nums text-[#111B18]">
                          {formatCurrency(d.price, currency, formatMode)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDishes((prev) => prev.filter((it) => it.id !== d.id))}
                          aria-label={`Eliminar ${d.name}`}
                          className="p-1 text-[#6E7E78] hover:text-[#B42318] rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tip / Service & Taxes */}
        <div className="pt-3 border-t border-[#DDE2DF] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#50605A]">Servicio / Propina</span>
            <div className="flex items-center gap-1.5">
              {TIP_PRESETS.map((pct) => {
                const active = customTip.trim() === '' && tipPercent === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => {
                      setCustomTip('');
                      setTipPercent(pct);
                    }}
                    className={`px-3 py-1.5 min-h-[34px] text-xs font-mono font-medium rounded-md border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#E9F3EF] border-[#0F6B4D]/40 text-[#0F6B4D]'
                        : 'bg-[#F6F7F6] border-[#DDE2DF] text-[#50605A] hover:text-[#111B18]'
                    }`}
                  >
                    {pct}%
                  </button>
                );
              })}
              <input
                type="text"
                inputMode="decimal"
                value={customTip}
                onChange={(e) => setCustomTip(e.target.value)}
                placeholder="Otro %"
                aria-label="Porcentaje de propina personalizado"
                className="w-20 px-2.5 py-1.5 min-h-[34px] text-xs font-mono tabular-nums bg-white border border-[#DDE2DF] rounded-md focus:border-[#0F6B4D] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <label className="inline-flex items-center gap-2 text-sm text-[#111B18] cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={applyIva}
                onChange={(e) => setApplyIva(e.target.checked)}
                className="w-4 h-4 accent-[#0F6B4D] rounded"
              />
              <span>Sumar IVA (16%)</span>
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-[#111B18] cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={applyIgtf}
                onChange={(e) => setApplyIgtf(e.target.checked)}
                className="w-4 h-4 accent-[#0F6B4D] rounded"
              />
              <span>Sumar IGTF (3%)</span>
            </label>
          </div>
        </div>

        {/* Optional Pago Móvil Info */}
        <div className="pt-3 border-t border-[#DDE2DF]">
          <button
            type="button"
            onClick={() => setShowPagoMovil((prev) => !prev)}
            className="w-full flex items-center justify-between text-xs font-medium text-[#50605A] hover:text-[#111B18] cursor-pointer py-1"
          >
            <span>Datos de Pago Móvil para el mensaje (opcional)</span>
            {showPagoMovil ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
          {showPagoMovil && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2.5">
              <input
                type="text"
                value={pagoMovil.bank}
                onChange={(e) => setPagoMovil((p) => ({ ...p, bank: e.target.value }))}
                placeholder="Banco (ej. 0102)"
                className="px-3 py-2 min-h-[38px] text-xs bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg focus:bg-white focus:border-[#0F6B4D] focus:outline-none"
              />
              <input
                type="text"
                value={pagoMovil.idNumber}
                onChange={(e) => setPagoMovil((p) => ({ ...p, idNumber: e.target.value }))}
                placeholder="Cédula (V-12345678)"
                className="px-3 py-2 min-h-[38px] text-xs font-mono bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg focus:bg-white focus:border-[#0F6B4D] focus:outline-none"
              />
              <input
                type="text"
                inputMode="tel"
                value={pagoMovil.phone}
                onChange={(e) => setPagoMovil((p) => ({ ...p, phone: e.target.value }))}
                placeholder="Teléfono (0414...)"
                className="px-3 py-2 min-h-[38px] text-xs font-mono bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg focus:bg-white focus:border-[#0F6B4D] focus:outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* Right: Summary & Share per Person */}
      <div className="lg:col-span-6 space-y-6">
        <div className="bg-white border border-[#DDE2DF] rounded-xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#DDE2DF] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#111B18]">
                Resumen de la cuenta
              </h2>
              <p className="text-xs text-[#50605A] mt-0.5">
                Tasa activa: {getRateLabel(billingRate)} ({formatRate(activeRateValue, formatMode)} Bs.)
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#EFF2F0] rounded-lg shrink-0">
              {(['usdBcv', 'eurBcv', 'usdtVes'] as RateKey[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setBillingRate(k)}
                  className={`px-2 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                    billingRate === k
                      ? 'bg-white text-[#111B18] shadow-xs'
                      : 'text-[#50605A] hover:text-[#111B18]'
                  }`}
                >
                  {k === 'usdBcv' ? 'BCV' : k === 'eurBcv' ? 'EUR' : 'USDT'}
                </button>
              ))}
            </div>
          </div>

          <div className="px-5 sm:px-6 py-4 space-y-2 text-sm border-b border-[#DDE2DF]">
            <div className="flex justify-between text-[#50605A]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums text-[#111B18]">
                {formatCurrency(billSummary.base, currency, formatMode)}
              </span>
            </div>
            {applyIva && (
              <div className="flex justify-between text-[#50605A]">
                <span>IVA (16%)</span>
                <span className="font-mono tabular-nums text-[#111B18]">
                  +{formatCurrency(billSummary.iva, currency, formatMode)}
                </span>
              </div>
            )}
            {activeTipPct > 0 && (
              <div className="flex justify-between text-[#50605A]">
                <span>
                  Servicio / Propina ({formatNumber(activeTipPct, activeTipPct % 1 === 0 ? 0 : 1, formatMode)}%)
                </span>
                <span className="font-mono tabular-nums text-[#111B18]">
                  +{formatCurrency(billSummary.tip, currency, formatMode)}
                </span>
              </div>
            )}
            {applyIgtf && (
              <div className="flex justify-between text-[#50605A]">
                <span>IGTF (3%)</span>
                <span className="font-mono tabular-nums text-[#111B18]">
                  +{formatCurrency(billSummary.igtf, currency, formatMode)}
                </span>
              </div>
            )}
            <div className="pt-2 border-t border-[#EFF2F0] flex items-baseline justify-between gap-2">
              <span className="font-semibold text-[#111B18]">Total general</span>
              <div className="text-right">
                <div className="text-xl font-mono font-semibold tabular-nums text-[#111B18]">
                  {formatBs(billSummary.grandTotalVes, formatMode)}
                </div>
                <div className="text-xs font-mono tabular-nums text-[#6E7E78]">
                  {formatCurrency(billSummary.grandTotal, currency, formatMode)}
                </div>
              </div>
            </div>
          </div>

          {/* Per-person Output */}
          {splitMode === 'equal' ? (
            <div className="px-5 sm:px-6 py-6 space-y-4">
              <div>
                <div className="text-xs font-medium text-[#50605A]">
                  Cuota por persona ({safePeopleCount} {safePeopleCount === 1 ? 'persona' : 'personas'})
                </div>
                <div className="mt-1 flex items-center justify-between gap-3">
                  <span className="text-3xl sm:text-4xl font-mono font-semibold tabular-nums text-[#0F6B4D]">
                    {formatBs(equalShare.ves, formatMode)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        formatNumber(equalShare.ves, 2, formatMode),
                        'equal-ves',
                        'Cuota en bolívares copiada.'
                      )
                    }
                    aria-label="Copiar cuota por persona en bolívares"
                    className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#50605A] hover:text-[#111B18] hover:bg-[#EFF2F0] cursor-pointer"
                  >
                    {copiedId === 'equal-ves' ? (
                      <Check className="w-4 h-4 text-[#0F6B4D]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-4 border-t border-[#EFF2F0] text-xs">
                <div>
                  <div className="text-[#6E7E78]">En USD BCV</div>
                  <div className="mt-0.5 text-base font-mono font-semibold tabular-nums text-[#111B18]">
                    ${formatNumber(equalShare.usdBcv, 2, formatMode)}
                  </div>
                </div>
                <div>
                  <div className="text-[#6E7E78]">En EUR BCV</div>
                  <div className="mt-0.5 text-base font-mono font-semibold tabular-nums text-[#1D4E7A]">
                    €{formatNumber(equalShare.eurBcv, 2, formatMode)}
                  </div>
                </div>
                <div>
                  <div className="text-[#6E7E78]">En USDT</div>
                  <div className="mt-0.5 text-base font-mono font-semibold tabular-nums text-[#9A5B13]">
                    {formatNumber(equalShare.usdt, 2, formatMode)}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#DDE2DF]">
              <div className="px-5 sm:px-6 py-2.5 bg-[#F6F7F6] flex items-center justify-between text-xs text-[#50605A]">
                <span>Detalle por persona (incluye compartidos, IVA y propina)</span>
                <span className="font-mono tabular-nums">
                  Pagaron {paidFriendsCount}/{friends.length}
                </span>
              </div>
              {itemizedBreakdown.map((row) => (
                <div
                  key={row.friend.id}
                  className={`px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                    row.friend.paid ? 'bg-[#E9F3EF]/35' : 'hover:bg-[#F6F7F6]/60'
                  }`}
                >
                  <label className="flex items-start gap-3 min-w-0 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={row.friend.paid}
                      onChange={() =>
                        setFriends((prev) =>
                          prev.map((f) =>
                            f.id === row.friend.id ? { ...f, paid: !f.paid } : f
                          )
                        )
                      }
                      className="mt-1 w-4 h-4 accent-[#0F6B4D] rounded shrink-0"
                    />
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-semibold truncate ${
                          row.friend.paid ? 'text-[#0F6B4D]' : 'text-[#111B18]'
                        }`}
                      >
                        {row.friend.name}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#6E7E78]">
                        Consumo {formatCurrency(row.personalBase, currency, formatMode)}
                        {row.sharedEach > 0
                          ? ` + comp. ${formatCurrency(row.sharedEach, currency, formatMode)}`
                          : ''}
                        {row.extras > 0
                          ? ` + extras ${formatCurrency(row.extras, currency, formatMode)}`
                          : ''}
                      </div>
                    </div>
                  </label>
                  <div className="flex items-center gap-2 shrink-0 text-right">
                    <div>
                      <div className="text-base font-mono font-semibold tabular-nums text-[#111B18]">
                        {formatBs(row.vesShare, formatMode)}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#6E7E78]">
                        ${formatNumber(row.usdBcv, 2, formatMode)} BCV ·{' '}
                        {formatNumber(row.usdt, 2, formatMode)} USDT
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          formatNumber(row.vesShare, 2, formatMode),
                          row.friend.id,
                          `Cuota de ${row.friend.name} copiada.`
                        )
                      }
                      aria-label={`Copiar monto de ${row.friend.name}`}
                      className="p-1.5 text-[#50605A] hover:text-[#111B18] hover:bg-[#EFF2F0] rounded cursor-pointer"
                    >
                      {copiedId === row.friend.id ? (
                        <Check className="w-3.5 h-3.5 text-[#0F6B4D]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="px-5 sm:px-6 py-4 bg-[#F6F7F6] border-t border-[#DDE2DF] flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() =>
                void copyText(
                  buildWhatsAppMessage(),
                  'whatsapp',
                  'Cuenta lista y copiada para el grupo de WhatsApp.'
                )
              }
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#0F6B4D] hover:bg-[#0B523B] rounded-lg transition-colors cursor-pointer"
            >
              {copiedId === 'whatsapp' ? (
                <Check className="w-4 h-4" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>Copiar para WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={handleSaveDivision}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#111B18] bg-white hover:bg-[#EFF2F0] border border-[#DDE2DF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-4 h-4" />
              <span>Guardar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
