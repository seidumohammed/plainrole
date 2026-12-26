/**
 * Invented administrators for the browser tests. A test must not work out the
 * slow fingerprints again each time, so they are written here. Each phone size
 * has its own, because every code can be used only once.
 */
export const adminPassword = "only for the tests here";
export const admins = [
  {
    name: "Desktop Admin",
    secret: "AS5GZKEHNKBK772SN377MMJAB4HMOI47",
    setting:
      "Desktop Admin:fgd4KIrooaSTgKOn_lcwAQ:81pFPB1Yz8DFpiBXdI4UMPaw5sp_QOCklLFiGcrPC5c:AS5GZKEHNKBK772SN377MMJAB4HMOI47",
  },
  {
    name: "Phone Admin",
    secret: "AAFY33QGIPRY3ATE33INA32HUNLZ35G6",
    setting:
      "Phone Admin:erc_vyE_gFKPTh6QlT9dbQ:AP8Er4poQ0ZGt2ebt5j8RhbwPpBozkNlDZWbp1SClEs:AAFY33QGIPRY3ATE33INA32HUNLZ35G6",
  },
];
