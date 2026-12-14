/**
 * Seeds 2 memorable test customer accounts (1 VIP, 1 Regular), each with
 * plants covering every growth stage, species, health/alert state,
 * multi-harvest/saved-seed season case, wilting/dead replant case,
 * VIP Auto-Care case, and an unredeemed activation code.
 *
 * Uses zero-value admin grants (`total: 0`, `variant: "days:365"`,
 * `source: "admin_grant"`) so seeding on a live deployment never inflates
 * Admin sales revenue.
 *
 * Usage (resets both test accounts to a fresh state):
 *   node scripts/seed-test-accounts.js
 *
 * Also imported by `prisma/seed.js` in create-if-missing mode so Render
 * deploys automatically provision both accounts without wiping test progress
 * on subsequent restarts (set RESET_TEST_CUSTOMERS=true to force a reset).
 */

import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  DEVICES,
  STAGES,
  devicesUnlockedAt,
  speciesFor,
  stageIndex,
} from '../src/services/plant-sim.js';
import { recomputeVipUntil } from '../src/services/membership.js';
import { hashRedeemCode } from '../src/services/redeem.js';

export const TEST_ACCOUNTS = {
  vip: {
    email: 'vip@bud.vn',
    name: 'Khách VIP',
    phone: '0901000001',
    code: 'BUD-VIP-2026',
    codeSpecies: 'bean',
  },
  regular: {
    email: 'user@bud.vn',
    name: 'Khách Thường',
    phone: '0901000002',
    code: 'BUD-USER-2026',
    codeSpecies: 'sunflower',
  },
};

export const DEFAULT_TEST_PASSWORD = process.env.TEST_ACCOUNT_PASSWORD || 'Bud@123456';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function localDayKey(at) {
  const offsetHours = Number(process.env.PLANT_TZ_OFFSET || 7);
  return new Date(at.getTime() + offsetHours * HOUR).toISOString().slice(0, 10);
}

function baseGrowthPoints(stageId, progress) {
  const idx = stageIndex(stageId);
  const prior = STAGES.slice(0, idx).reduce((sum, s) => sum + s.growthNeeded, 0);
  const currentNeeded = STAGES[idx]?.growthNeeded || 0;
  return round1(prior + (progress / 100) * currentNeeded);
}

/**
 * Care logs placed >= 26h ago so EVERY care action is immediately off-cooldown
 * for testing, while still >= plantedAt so stage tasks count properly.
 */
function buildCareLogs(plantId, spec, activatedAt, plantedAt, now) {
  const ago = (ms) => new Date(now.getTime() - ms);
  const logs = [];
  if (spec.stageLogs?.length) {
    spec.stageLogs.forEach((entry, idx) => {
      const hoursAgo = entry.hoursAgo ?? (26 + idx * 5);
      const at = ago(hoursAgo * HOUR);
      logs.push({
        plantId,
        action: entry.action,
        stage: entry.stage || spec.stage,
        growth: entry.auto ? 0 : (entry.growth ?? 8),
        auto: Boolean(entry.auto),
        detail: entry.auto
          ? { keeper: true, count: entry.count || 2 }
          : { seeded: true },
        createdAt: at < plantedAt ? new Date(plantedAt.getTime() + (idx + 1) * 60_000) : at,
      });
    });
    return logs;
  }

  const fallbackActions = {
    seed: ['water', 'mist'],
    sprout: ['water', 'mist'],
    seedling: ['water', 'fertilize', 'prune'],
    vegetative: ['water', 'fertilize', 'prune'],
    budding: ['water', 'pest_check', 'prune'],
    flowering: ['water', 'pollinate', 'pest_check'],
    fruiting: ['water', 'fertilize', 'pest_check'],
    mature: ['water', 'fertilize', 'harvest'],
  };
  const actions = fallbackActions[spec.stage] || ['water'];
  for (let i = 0; i < Math.min(4, actions.length); i += 1) {
    const at = ago((26 + i * 7) * HOUR);
    if (at < activatedAt) break;
    logs.push({
      plantId,
      action: actions[i],
      stage: spec.stage,
      growth: actions[i] === 'harvest' ? 0 : 7.5,
      auto: false,
      detail: { seeded: true },
      createdAt: at,
    });
  }
  return logs;
}

function buildSensorReadings(plantId, spec, now) {
  const ago = (ms) => new Date(now.getTime() - ms);
  const readings = [];
  const POINTS = 36;
  const tz = Number(process.env.PLANT_TZ_OFFSET || 7);
  for (let i = POINTS; i >= 0; i -= 1) {
    const at = ago(i * ((2 * DAY) / POINTS));
    const hour = (at.getUTCHours() + tz) % 24;
    const daylight = Math.max(0, Math.sin(((hour - 6) / 12.5) * Math.PI));
    const wave = (i % 9) / 9;
    readings.push({
      plantId,
      moisture: round1(clamp(spec.moisture - 10 + wave * 18, 5, 98)),
      temperature: round1(23 + daylight * 6.5),
      humidity: round1(76 - daylight * 20),
      light: round1(daylight * 90),
      nutrient: round1(clamp(spec.nutrient + (i - POINTS / 2) * 0.25, 5, 98)),
      health: round1(clamp(spec.health + (spec.diedHoursAgo != null ? (i / POINTS) * 20 : -(i / POINTS) * 5), 5, 100)),
      recordedAt: at,
    });
  }
  return readings;
}

const VIP_PLANTS = [
  {
    nickname: 'Hạt Đậu Mới Gieo',
    species: 'bean',
    stage: 'seed',
    progress: 25,
    moisture: 68,
    nutrient: 74,
    health: 94,
    pestRisk: 4,
    streak: 1,
    ageDays: 2,
    caseDesc: 'Giai đoạn 1 (Hạt giống) · mới trồng, khoẻ mạnh',
  },
  {
    nickname: 'Mầm Hướng Dương Khát',
    species: 'sunflower',
    stage: 'sprout',
    progress: 55,
    moisture: 18,
    nutrient: 65,
    health: 68,
    pestRisk: 14,
    streak: 2,
    ageDays: 4,
    caseDesc: 'Giai đoạn 2 (Mầm) · đất khô khát nước (cảnh báo tưới)',
  },
  {
    nickname: 'Cà Rốt Đói Dinh Dưỡng',
    species: 'carrot',
    stage: 'seedling',
    progress: 60,
    moisture: 58,
    nutrient: 18,
    health: 76,
    pestRisk: 12,
    streak: 4,
    ageDays: 6,
    caseDesc: 'Giai đoạn 3 (Cây con) · thiếu dinh dưỡng (cảnh báo bón phân)',
  },
  {
    nickname: 'Bắp Ngô Sắp Lên Chặng',
    species: 'corn',
    stage: 'vegetative',
    progress: 100,
    moisture: 56,
    nutrient: 62,
    health: 92,
    pestRisk: 10,
    streak: 6,
    ageDays: 9,
    plantedDaysAgo: 6,
    actuatorsOn: true,
    stageLogs: [
      { action: 'water', hoursAgo: 72 },
      { action: 'water', hoursAgo: 52 },
      { action: 'water', hoursAgo: 30 },
      { action: 'fertilize', hoursAgo: 44 },
      { action: 'prune', hoursAgo: 36 },
    ],
    caseDesc: 'Giai đoạn 4 (Phát triển) · đủ 100% điểm, bấm Xới đất 1 phát lên Ra nụ ngay',
  },
  {
    nickname: 'Ớt Lửa Sâu Bệnh & Úng',
    species: 'pepper',
    stage: 'budding',
    progress: 48,
    moisture: 91,
    nutrient: 55,
    health: 64,
    pestRisk: 72,
    streak: 5,
    ageDays: 12,
    caseDesc: 'Giai đoạn 5 (Ra nụ) · đất úng nước (91%) & sâu bệnh cao (72%)',
  },
  {
    nickname: 'Cà Chua Hoa (Auto VIP)',
    species: 'tomato',
    stage: 'flowering',
    progress: 68,
    moisture: 55,
    nutrient: 60,
    health: 89,
    pestRisk: 16,
    streak: 10,
    ageDays: 15,
    autoCareOn: true,
    actuatorsOn: true,
    stageLogs: [
      { action: 'water', hoursAgo: 32 },
      { action: 'pollinate', hoursAgo: 28 },
      { action: 'water', auto: true, count: 2, hoursAgo: 12 },
    ],
    caseDesc: 'Giai đoạn 6 (Ra hoa) · Bộ chăm tự động VIP đang BẬT + sẵn thụ phấn',
  },
  {
    nickname: 'Ớt Lửa Đợt 2/3',
    species: 'pepper',
    stage: 'fruiting',
    progress: 78,
    moisture: 54,
    nutrient: 52,
    health: 93,
    pestRisk: 12,
    streak: 14,
    ageDays: 20,
    plantedDaysAgo: 4,
    harvestCount: 1,
    autoCareOn: true,
    actuatorsOn: true,
    harvestRecords: [
      { number: 1, stars: 3, avgHealth: 92, careCount: 24, streak: 11, days: 16, daysAgo: 4 },
    ],
    caseDesc: 'Giai đoạn 7 (Kết trái) · đa thu hoạch đợt 1/3 (có Chứng nhận 3 sao)',
  },
  {
    nickname: 'Bắp Ngô Chín Chờ Hái',
    species: 'corn',
    stage: 'mature',
    progress: 100,
    moisture: 58,
    nutrient: 64,
    health: 96,
    pestRisk: 6,
    streak: 16,
    ageDays: 22,
    autoCareOn: true,
    actuatorsOn: true,
    caseDesc: 'Giai đoạn 8 (Thu hoạch) · CHÍN SẴN, bấm Thu hoạch ngay',
  },
  {
    nickname: 'Cà Chua Vụ 2 · Gieo Vụ 3',
    species: 'tomato',
    stage: 'mature',
    progress: 100,
    moisture: 60,
    nutrient: 60,
    health: 94,
    pestRisk: 5,
    streak: 18,
    ageDays: 35,
    harvestedDaysAgo: 2,
    harvestCount: 3,
    season: 2,
    harvestRecords: [
      { number: 1, stars: 3, avgHealth: 91, careCount: 22, streak: 9, days: 18, daysAgo: 14 },
      { number: 2, stars: 3, avgHealth: 93, careCount: 30, streak: 14, days: 25, daysAgo: 8 },
      { number: 3, stars: 3, avgHealth: 95, careCount: 38, streak: 18, days: 33, daysAgo: 2 },
    ],
    caseDesc: 'Đã thu xong 3/3 (vụ 2) · test quyền VIP gieo hạt vụ 3',
  },
  {
    nickname: 'Đậu Leo Héo Nặng',
    species: 'bean',
    stage: 'seedling',
    progress: 40,
    moisture: 11,
    nutrient: 26,
    health: 8,
    pestRisk: 58,
    wiltHours: 76,
    streak: 0,
    ageDays: 8,
    autoCareOn: false,
    caseDesc: 'Héo nặng sắp chết (còn ~20 giờ) · test tưới cứu hoặc bật Auto-Care',
  },
  {
    nickname: 'Hướng Dương Đã Héo Khô',
    species: 'sunflower',
    stage: 'vegetative',
    progress: 32,
    moisture: 4,
    nutrient: 18,
    health: 5,
    pestRisk: 65,
    wiltHours: 96,
    diedHoursAgo: 6,
    streak: 0,
    ageDays: 14,
    caseDesc: 'Đã héo khô (chết) · test bấm Trồng lại từ hạt miễn phí',
  },
];

const REGULAR_PLANTS = [
  {
    nickname: 'Hạt Cà Rốt Mới Gieo',
    species: 'carrot',
    stage: 'seed',
    progress: 25,
    moisture: 66,
    nutrient: 72,
    health: 91,
    pestRisk: 5,
    streak: 1,
    ageDays: 2,
    caseDesc: 'Giai đoạn 1 (Hạt giống) · mới trồng, thấy Auto-Care bị khoá VIP',
  },
  {
    nickname: 'Mầm Đậu Khát Nước',
    species: 'bean',
    stage: 'sprout',
    progress: 50,
    moisture: 19,
    nutrient: 64,
    health: 70,
    pestRisk: 12,
    streak: 2,
    ageDays: 4,
    caseDesc: 'Giai đoạn 2 (Mầm) · đất khô khát nước (cảnh báo tưới)',
  },
  {
    nickname: 'Hướng Dương Đói Phân',
    species: 'sunflower',
    stage: 'seedling',
    progress: 55,
    moisture: 56,
    nutrient: 17,
    health: 76,
    pestRisk: 14,
    streak: 3,
    ageDays: 6,
    caseDesc: 'Giai đoạn 3 (Cây con) · thiếu dinh dưỡng (cảnh báo bón phân)',
  },
  {
    nickname: 'Bắp Ngô Sắp Lên Chặng',
    species: 'corn',
    stage: 'vegetative',
    progress: 100,
    moisture: 58,
    nutrient: 60,
    health: 90,
    pestRisk: 11,
    streak: 5,
    ageDays: 9,
    plantedDaysAgo: 6,
    stageLogs: [
      { action: 'water', hoursAgo: 70 },
      { action: 'water', hoursAgo: 50 },
      { action: 'water', hoursAgo: 28 },
      { action: 'fertilize', hoursAgo: 42 },
      { action: 'prune', hoursAgo: 34 },
    ],
    caseDesc: 'Giai đoạn 4 (Phát triển) · đủ 100% điểm, bấm Xới đất 1 phát lên Ra nụ ngay',
  },
  {
    nickname: 'Ớt Lửa Nhiều Sâu Bệnh',
    species: 'pepper',
    stage: 'budding',
    progress: 50,
    moisture: 52,
    nutrient: 50,
    health: 68,
    pestRisk: 74,
    streak: 4,
    ageDays: 12,
    caseDesc: 'Giai đoạn 5 (Ra nụ) · sâu bệnh cao (74%), test soi sâu bệnh',
  },
  {
    nickname: 'Cà Chua Đang Nở Hoa',
    species: 'tomato',
    stage: 'flowering',
    progress: 65,
    moisture: 56,
    nutrient: 58,
    health: 88,
    pestRisk: 15,
    streak: 7,
    ageDays: 15,
    caseDesc: 'Giai đoạn 6 (Ra hoa) · sẵn sàng thụ phấn (khoá Auto-Care VIP)',
  },
  {
    nickname: 'Đậu Leo Đợt 2/3',
    species: 'bean',
    stage: 'fruiting',
    progress: 75,
    moisture: 54,
    nutrient: 48,
    health: 86,
    pestRisk: 16,
    streak: 9,
    ageDays: 19,
    plantedDaysAgo: 4,
    harvestCount: 1,
    harvestRecords: [
      { number: 1, stars: 2, avgHealth: 78, careCount: 18, streak: 5, days: 15, daysAgo: 4 },
    ],
    caseDesc: 'Giai đoạn 7 (Kết trái) · đã hái 1/3 đợt (Chứng nhận 2 sao)',
  },
  {
    nickname: 'Cà Chua Chín Chờ Hái',
    species: 'tomato',
    stage: 'mature',
    progress: 100,
    moisture: 57,
    nutrient: 62,
    health: 95,
    pestRisk: 8,
    streak: 12,
    ageDays: 21,
    caseDesc: 'Giai đoạn 8 (Thu hoạch) · CHÍN SẴN, bấm Thu hoạch đợt 1/3 ngay',
  },
  {
    nickname: 'Cà Rốt Xong · Gieo Vụ 2',
    species: 'carrot',
    stage: 'mature',
    progress: 100,
    moisture: 60,
    nutrient: 60,
    health: 92,
    pestRisk: 5,
    streak: 10,
    ageDays: 24,
    harvestedDaysAgo: 3,
    harvestCount: 1,
    season: 1,
    harvestRecords: [
      { number: 1, stars: 3, avgHealth: 89, careCount: 20, streak: 8, days: 21, daysAgo: 3 },
    ],
    caseDesc: 'Đã thu xong vụ 1 · tài khoản thường được gieo miễn phí vụ 2',
  },
  {
    nickname: 'Hướng Dương Vụ 2 · Cần VIP',
    species: 'sunflower',
    stage: 'mature',
    progress: 100,
    moisture: 60,
    nutrient: 60,
    health: 90,
    pestRisk: 5,
    streak: 11,
    ageDays: 40,
    harvestedDaysAgo: 2,
    harvestCount: 1,
    season: 2,
    harvestRecords: [
      { number: 1, stars: 3, avgHealth: 88, careCount: 22, streak: 9, days: 19, daysAgo: 2 },
    ],
    caseDesc: 'Đã thu xong vụ 2 · test giới hạn Thường: gieo vụ 3 báo cần VIP',
  },
  {
    nickname: 'Ớt Lửa Héo Nặng',
    species: 'pepper',
    stage: 'seedling',
    progress: 36,
    moisture: 10,
    nutrient: 24,
    health: 8,
    pestRisk: 60,
    wiltHours: 78,
    streak: 0,
    ageDays: 8,
    caseDesc: 'Héo nặng sắp chết (còn ~18 giờ) · phải tưới cứu thủ công',
  },
  {
    nickname: 'Bắp Ngô Đã Héo Khô',
    species: 'corn',
    stage: 'budding',
    progress: 40,
    moisture: 4,
    nutrient: 16,
    health: 5,
    pestRisk: 68,
    wiltHours: 96,
    diedHoursAgo: 8,
    streak: 0,
    ageDays: 15,
    caseDesc: 'Đã héo khô (chết) · test bấm Trồng lại từ hạt miễn phí',
  },
];

async function wipeAccountData(prisma, userId, code) {
  await prisma.redeemCode.deleteMany({ where: { codeHash: hashRedeemCode(code) } });
  await prisma.plantHarvest.deleteMany({ where: { userId } });
  await prisma.virtualPlant.deleteMany({ where: { userId } });
  await prisma.reward.deleteMany({ where: { userId } });
  await prisma.userEntitlement.deleteMany({ where: { userId } });
  await prisma.redeemCodeRedemption.deleteMany({ where: { userId } });
  await prisma.aiDailyUsage.deleteMany({ where: { userId } });
  await prisma.gardenPreference.deleteMany({ where: { userId } });
  await prisma.order.deleteMany({ where: { userId } });
  await prisma.user.update({ where: { id: userId }, data: { vipUntil: null } });
}

async function createPlantFromSpec(prisma, userId, productBySpecies, spec, now) {
  const ago = (ms) => new Date(now.getTime() - ms);
  const product = productBySpecies[spec.species];
  if (!product) {
    throw new Error(`Không tìm thấy sản phẩm published cho giống "${spec.species}".`);
  }

  const activatedAt = ago(spec.ageDays * DAY);
  const plantedAt = ago((spec.plantedDaysAgo ?? spec.ageDays) * DAY);
  const unlocked = new Set(devicesUnlockedAt(spec.stage));
  const harvestedAt = spec.harvestedDaysAgo != null ? ago(spec.harvestedDaysAgo * DAY) : null;
  const diedAt = spec.diedHoursAgo != null ? ago(spec.diedHoursAgo * HOUR) : null;

  const plant = await prisma.virtualPlant.create({
    data: {
      userId,
      productId: product.id,
      nickname: spec.nickname,
      stage: spec.stage,
      stageProgress: spec.progress,
      growthPoints: baseGrowthPoints(spec.stage, spec.progress),
      moisture: spec.moisture,
      nutrient: spec.nutrient,
      health: spec.health,
      pestRisk: spec.pestRisk,
      careStreak: spec.streak,
      lastCareDate: localDayKey(ago(1 * DAY)),
      lastTickAt: now,
      activatedAt,
      plantedAt,
      createdAt: activatedAt,
      wiltHours: spec.wiltHours || 0,
      diedAt,
      attempt: spec.attempt || 1,
      harvestedAt,
      harvestCount: spec.harvestCount || 0,
      season: spec.season || 1,
      devices: {
        create: DEVICES.map((d) => {
          const isUnlocked = unlocked.has(d.type);
          let autoMode = false;
          if (d.type === 'auto_care') {
            autoMode = Boolean(spec.autoCareOn);
          } else if (isUnlocked && d.kind === 'actuator' && spec.actuatorsOn) {
            autoMode = true;
          }
          return {
            type: d.type,
            unlocked: isUnlocked,
            autoMode,
            battery: spec.diedHoursAgo != null ? 38 : 72 + ((d.type.length * 5) % 25),
          };
        }),
      },
    },
  });

  const logs = buildCareLogs(plant.id, spec, activatedAt, plantedAt, now);
  if (logs.length) {
    await prisma.plantCareLog.createMany({ data: logs });
  }

  const readings = buildSensorReadings(plant.id, spec, now);
  await prisma.plantSensorReading.createMany({ data: readings });

  if (spec.harvestRecords?.length) {
    await prisma.plantHarvest.createMany({
      data: spec.harvestRecords.map((h) => ({
        plantId: plant.id,
        userId,
        number: h.number,
        stars: h.stars,
        avgHealth: h.avgHealth,
        careCount: h.careCount,
        streak: h.streak,
        days: h.days,
        speciesKey: spec.species,
        createdAt: ago((h.daysAgo ?? 2) * DAY),
      })),
    });
  }

  return plant;
}

async function seedOneAccount(prisma, {
  info,
  password,
  isVip,
  plants,
  productBySpecies,
  vipPlan,
  codeCreatorId,
  reset,
  now,
}) {
  const existing = await prisma.user.findUnique({
    where: { email: info.email },
    select: { id: true, email: true, name: true, vipUntil: true, _count: { select: { plants: true } } },
  });

  if (existing && !reset && existing._count.plants > 0) {
    return { user: existing, plants: [], code: info.code, skipped: true };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { email: info.email },
    update: {
      name: info.name,
      role: 'customer',
      status: 'active',
      passwordHash,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      email: info.email,
      name: info.name,
      role: 'customer',
      status: 'active',
      passwordHash,
    },
  });

  await wipeAccountData(prisma, user.id, info.code);

  // Grant video/AI/upload entitlements cleanly via admin_grant (0đ fake revenue)
  const allKits = Object.values(productBySpecies);
  const features = ['ai_assistant', 'instruction_videos', 'image_uploads'];
  await prisma.userEntitlement.createMany({
    data: allKits.flatMap((p) =>
      features.map((feature) => ({
        userId: user.id,
        feature,
        productId: p.id,
        source: 'admin_grant',
      })),
    ),
  });

  // Complimentary zero-value VIP grant (365 days) so Admin revenue stays 0đ
  if (isVip) {
    await prisma.order.create({
      data: {
        userId: user.id,
        total: 0,
        status: 'delivered',
        paidAt: now,
        deliveredAt: now,
        shippingName: info.name,
        shippingPhone: info.phone,
        shippingAddress: 'Cấp bởi admin — 365 ngày VIP, không giao hàng.',
        note: 'admin.grant_vip',
        items: { create: [{ productId: vipPlan.id, qty: 1, unitPrice: 0, variant: 'days:365' }] },
      },
    });
    await recomputeVipUntil(prisma, user.id);

    await prisma.gardenPreference.create({
      data: { userId: user.id, scene: 'sakura', decoration: 'ceramic' },
    });

    await prisma.reward.create({
      data: { userId: user.id, type: 'free_workshop', milestone: 1, status: 'available' },
    });
  }

  const createdPlants = [];
  for (const spec of plants) {
    const plant = await createPlantFromSpec(prisma, user.id, productBySpecies, spec, now);
    createdPlants.push({ plant, spec });
  }

  const codeProduct = productBySpecies[info.codeSpecies];
  await prisma.redeemCode.create({
    data: {
      codeHash: hashRedeemCode(info.code),
      label: `Mã kích hoạt test · ${codeProduct.name}`,
      description: `Mã test dành cho ${info.email}`,
      features: ['ai_assistant', 'instruction_videos', 'image_uploads'],
      productId: codeProduct.id,
      maxUses: 1,
      usedCount: 0,
      perUserLimit: 1,
      status: 'active',
      createdByUserId: codeCreatorId || user.id,
    },
  });

  const refreshed = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true, name: true, vipUntil: true },
  });

  return { user: refreshed, plants: createdPlants, code: info.code, skipped: false };
}

/**
 * Provisions `vip@bud.vn` and `user@bud.vn` with full plant test cases.
 * When `reset` is false, existing accounts that already have plants are left
 * untouched so deploys/restarts never wipe ongoing test state.
 */
export async function seedTestCustomerAccounts(prisma, { reset = false, password = DEFAULT_TEST_PASSWORD } = {}) {
  const now = new Date();
  const kits = await prisma.product.findMany({
    where: { category: 'kit', status: 'published' },
    orderBy: { id: 'asc' },
  });

  const productBySpecies = {};
  for (const kit of kits) {
    const key = speciesFor(kit).key;
    if (key !== 'generic' && !productBySpecies[key]) {
      productBySpecies[key] = kit;
    }
  }

  const requiredSpecies = ['bean', 'carrot', 'corn', 'pepper', 'sunflower', 'tomato'];
  const missing = requiredSpecies.filter((k) => !productBySpecies[k]);
  if (missing.length) {
    throw new Error(`Thiếu bộ kit published cho giống: ${missing.join(', ')}.`);
  }

  const vipPlan = await prisma.product.findFirst({
    where: { category: 'membership', status: 'published' },
    orderBy: { price: 'asc' },
  });
  if (!vipPlan) {
    throw new Error('Không tìm thấy gói VIP membership trong DB.');
  }

  const admin = await prisma.user.findFirst({ where: { role: 'admin' }, select: { id: true } });

  const vip = await seedOneAccount(prisma, {
    info: TEST_ACCOUNTS.vip,
    password,
    isVip: true,
    plants: VIP_PLANTS,
    productBySpecies,
    vipPlan,
    codeCreatorId: admin?.id,
    reset,
    now,
  });

  const regular = await seedOneAccount(prisma, {
    info: TEST_ACCOUNTS.regular,
    password,
    isVip: false,
    plants: REGULAR_PLANTS,
    productBySpecies,
    vipPlan,
    codeCreatorId: admin?.id,
    reset,
    now,
  });

  return { vip, regular, password };
}

async function runCli() {
  const prisma = new PrismaClient();
  try {
    // Clean up earlier local-only emails if present so there are no duplicate test accounts.
    for (const legacyEmail of ['vip@bud.local', 'user@bud.local']) {
      const legacy = await prisma.user.findUnique({ where: { email: legacyEmail }, select: { id: true } });
      if (legacy) {
        await prisma.order.deleteMany({ where: { userId: legacy.id } });
        await prisma.user.delete({ where: { id: legacy.id } });
      }
    }

    const { vip, regular, password } = await seedTestCustomerAccounts(prisma, { reset: true });

    console.log('\n=== ĐÃ TẠO 2 TÀI KHOẢN TEST THÀNH CÔNG ===');
    console.log(`Mật khẩu chung: ${password}\n`);

    for (const res of [vip, regular]) {
      const vipTag = res.user.vipUntil
        ? `VIP đến ${res.user.vipUntil.toISOString().slice(0, 10)}`
        : 'Tài khoản Thường (Regular)';
      console.log(`• ${res.user.email} (${res.user.name}) — ${vipTag}`);
      console.log(`  Mã kích hoạt chưa dùng: ${res.code}`);
      res.plants.forEach(({ spec }, i) => {
        console.log(`  ${String(i + 1).padStart(2)}. ${spec.nickname.padEnd(26)} ${spec.caseDesc}`);
      });
      console.log('');
    }
  } finally {
    await prisma.$disconnect();
  }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  runCli().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
