// Every text of the help line in one place (Kim 2026-12-29, docs/hjalpen.md): the side quests of
// Gamla stan are the game, and these are the words that lead from one to the next. Nothing here
// says anything about a real place that the quest itself does not say (sido/quests/*.js).
//
// No imports: story.js, hjalp_missions.js, titlemenu.js and the voices' builder
// (tools/audio/voices/lines.mjs) all read this.

export const HJALP_TEXT = {
  // Mormor's messages on the phone (story.js): text(name)
  sms: {
    intro: (n) => `Hej${n ? ' ' + n : ''}! Middagen dröjer. Prästen vid Storkyrkan behöver hjälp med stolar. Kan du springa dit? Kram Mormor`,
    kom: () => 'Nu är maten klar. Nu kan du komma! Färjan går från Slussen. Kram Mormor',
    kaj: () => 'Jag står på bryggan och väntar på dig. Kram ❤️',
  },
  // Mormor on the pier (story.js, the goal line): (name, helped) with helped the number she has helped
  brygga: [
    (n) => `Mormor: Där är du ju${n ? ', ' + n : ''}!`,
    // ("så många" is true from three; one or two is "folk på vägen")
    (n, helped) => (helped >= 3 ? 'Mormor: Hela vägen själv. Och så många du har hjälpt!' : helped > 0 ? 'Mormor: Hela vägen själv. Och du har hjälpt folk på vägen!' : 'Mormor: Hela vägen själv.'),
    () => 'Mormor: Kom nu, middagen står framme.',
  ],
  // the goal line once Mormor has written, and when nobody in Gamla stan is left to help
  ferry: 'Ta färjan från Slussen till mormor',
  // what the one she helped says when the next in the order is not the one their own line names
  more: 'Jag vet fler som behöver hjälp. Följ lapparna!',
  // the title's line for a profile (titlemenu.js)
  title: (n, of) => `Har hjälpt ${n} av ${of} i Gamla stan`,
  // per side quest: goal is the goal line (who and where, at most 45 characters, missions.js LINE_MAX),
  // say is what the one before it in the order says when she has helped them (spoken, voices.js)
  quests: {
    stolar: { goal: 'Prästen vid Storkyrkan behöver hjälp', say: 'Prästen vid Storkyrkan behöver hjälp med stolar. Följ lapparna!' },
    jarnpojken: { goal: 'Tyra vid Finska kyrkan hittar inte Järnpojken', say: 'Tyra och hennes morfar vid Finska kyrkan hittar inte Järnpojken. Följ lapparna dit!' },
    borshuset: { goal: 'Vinden tog Ingrids ordkort vid Börshuset', say: 'Ingrid vid Börshuset på Stortorget behöver hjälp. Vinden tog hennes ordkort!' },
    trotzig: { goal: 'Nora har paket vid Mårten Trotzigs gränd', say: 'Nora kör bud och står vid Mårten Trotzigs gränd. Hon har tre paket och gränden är så smal!' },
    freden: { goal: 'Kocken på Den Gyldene Freden behöver hjälp', say: 'Kocken på Den Gyldene Freden behöver hjälp med att duka. Följ lapparna dit!' },
    lena: { goal: 'Lena vid Storkyrkoskolan hittar inte barnen', say: 'Rektor Lena på Storkyrkoskolan hittar inte barnen. De leker kurragömma!' },
    sankt_goran: { goal: 'Agnes vid Köpmantorget vill prova en letlek', say: 'Agnes är guide och står vid statyn på Köpmantorget. Hon vill prova en letlek på någon!' },
    fisk: { goal: 'Rut på Slottskajen har sålt slut på fisk', say: 'Rut säljer fisk på Slottskajen. Nu har hon sålt slut och behöver någon som fiskar!' },
    kungen: { goal: 'Hälsa på kungen på Yttre borggården', say: 'Kungen står på Yttre borggården. Han vill att någon hälsar fint på honom!' },
    mogges: { goal: 'Mogge på Munkbron behöver hjälp med sushin', say: 'Mogge gör sushi på Munkbron. I kväll har han fullt upp och behöver hjälp!' },
    bashqim: { goal: 'Bashqim vid Munkbron har ont i ryggen', say: 'Bashqim säljer frukt på Munkbron. Han har ont i ryggen och lådorna är tunga!' },
    fiskaffaren: { goal: 'Olle på Mälartorget väntar på fiskbilen', say: 'Olle i fiskaffären på Mälartorget behöver fisk. Fiskbilen sitter fast i en bilkö!' },
  },
};
