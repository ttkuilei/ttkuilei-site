export default {
  profile: {
    name: "ttkuilei",
    bilibiliUid: "3546652853930972",
    bilibiliSearch: "https://space.bilibili.com/3546652853930972",
    leaderboard: "https://docs.google.com/spreadsheets/d/1v7tpe9jJp1cENpwtwJp4Hrn6c1RVniQI4vyyllQwU-A/"
  },
  sync: {
    staleAfterHours: 6,
    translationModel: process.env.TRANSLATION_MODEL || "gpt-5-mini",
    translationApiBase: process.env.TRANSLATION_API_BASE || "https://api.openai.com/v1"
  }
};
