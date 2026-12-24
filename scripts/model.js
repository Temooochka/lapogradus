/* ЛапоГрадус — модель «погода под лапами».
   Та же формула, что и в Colab-ноутбуке: T_асфальта = T_воздуха + k·S_эфф / (1 + β·(v_улица − 0.5)),
   где S_эфф — солнечная радиация, сглаженная с постоянной времени 2 ч. */
(function (global) {
  "use strict";

  const TAU_H = 2.0;          // тепловая инерция асфальта, часы
  const BETA = 0.15;          // ослабление нагрева ветром, на м/с
  const LEVELS = [
    { level: 1, key: "cool",    from: -99, to: 35,  label: "Прохладно", advice: "Гуляйте спокойно — лапам ничего не грозит." },
    { level: 2, key: "comfort", from: 35,  to: 44,  label: "Тепло",     advice: "Можно гулять. Длинную прогулку — по траве и в тени." },
    { level: 3, key: "caution", from: 44,  to: 49,  label: "Осторожно", advice: "Асфальт горячий: сделайте «7-секундный тест» и сократите прогулку." },
    { level: 4, key: "danger",  from: 49,  to: 999, label: "Опасно",    advice: "По асфальту не гулять: только трава, тень, ботинки. Дождитесь вечера." }
  ];

  function calibrateK(peakRadiation, deltaT) {
    // калибровка по WSU: ясный безветренный день с пиком 950 Вт/м² даёт ΔT = 27 °C
    peakRadiation = peakRadiation || 950; deltaT = deltaT || 27;
    const a = Math.exp(-1 / TAU_H);
    let s = 0, max = 0;
    for (let h = 0; h < 48; h++) {
      const x = (h >= 5 && h < 19) ? peakRadiation * Math.sin(Math.PI * (h - 5) / 14) : 0;
      s = a * s + (1 - a) * x; if (s > max) max = s;
    }
    return deltaT / max;
  }
  const K = calibrateK();

  function asphaltSeries(air, swr, wind10) {
    const a = Math.exp(-1 / TAU_H), out = [];
    let s = 0;
    for (let i = 0; i < air.length; i++) {
      const x = (swr[i] == null || isNaN(swr[i])) ? 0 : swr[i];
      s = i === 0 ? x : a * s + (1 - a) * x;
      const v = 0.6 * (wind10[i] || 0) / 3.6;            // ветер у земли ≈ 60 % ветра на 10 м
      const t = (air[i] == null ? 0 : air[i]) + K * s / (1 + BETA * Math.max(v - 0.5, 0));
      out.push(Math.round(t * 10) / 10);
    }
    return out;
  }

  // персонализация: сдвиг порогов под конкретную собаку (экспертные коэффициенты v1)
  function profileShift(p) {
    p = p || {};
    let s = 0;
    if (p.size === "small") s -= 4;          // маленькие собаки быстрее перегреваются и мёрзнут
    if (p.coat === "double") s -= 4;         // густая двойная шерсть
    if (p.coat === "short") s += 1;
    if (p.muzzle === "brachy") s -= 4;       // короткомордые породы плохо переносят жару
    if (p.age === "puppy" || p.age === "senior") s -= 2;
    return Math.max(-8, Math.min(2, s));
  }

  function levelOf(t, shift) {
    const x = t - (shift || 0);
    for (const L of LEVELS) if (x < L.to) return L;
    return LEVELS[3];
  }

  // зимний режим: вероятность обработки дорог реагентами
  function reagentRisk(air, precip, snow, rh) {
    const nearZero = air >= -12 && air <= 2;
    const wet = (precip || 0) >= 0.1 || (snow || 0) >= 0.1;
    if (nearZero && wet) return { level: "high", text: "Снег и лёд при температуре около нуля: дороги, скорее всего, обработают реагентом. После прогулки вымойте лапы или наденьте ботинки." };
    if (nearZero && (rh || 0) >= 85) return { level: "mid", text: "Влажно и около нуля: возможна обработка дорог. Промойте лапы после прогулки." };
    return { level: "low", text: "Условий для обработки дорог реагентами сейчас нет." };
  }

  function coldRisk(air, p) {
    p = p || {};
    const limit = p.size === "small" ? -10 : p.coat === "short" ? -12 : -18;
    if (air <= limit) return { level: "high", text: "Мороз " + Math.round(air) + "°: для такой собаки это сильный холод. Короткая прогулка, попона, следите за подушечками." };
    if (air <= limit + 5) return { level: "mid", text: "Холодно: сократите прогулку и следите, чтобы собака не мёрзла." };
    return { level: "low", text: "" };
  }

  global.LG = { K, LEVELS, asphaltSeries, profileShift, levelOf, reagentRisk, coldRisk, TAU_H, BETA };
})(window);
