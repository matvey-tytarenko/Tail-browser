!define MUI_BGCOLOR "FAF7FF"
!define MUI_TEXTCOLOR "241D37"
!define MUI_WELCOMEFINISHPAGE_TITLE_3LINES
!define MUI_FINISHPAGE_LINK "Tail · GitHub"
!define MUI_FINISHPAGE_LINK_LOCATION "https://github.com/matvey-tytarenko/Tail-browser"
!define MUI_FINISHPAGE_LINK_COLOR "7239A2"
!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Добро пожаловать в Tail"
  !define MUI_WELCOMEPAGE_TEXT "Твой браузер. Твой стиль.$\r$\n$\r$\nВыбери папку для установки Tail. При первом запуске ты сможешь настроить тему, поиск и анимации.$\r$\n$\r$\nБраузер по умолчанию изменится только после твоего подтверждения в Windows."
  !insertmacro MUI_PAGE_WELCOME
!macroend
!macro customFinishPage
  Function LaunchTail
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" ""
  FunctionEnd
  !define MUI_FINISHPAGE_TITLE "Tail готов к запуску"
  !define MUI_FINISHPAGE_TEXT "Открой Tail и выбери оформление. Вернуться к гайду можно в любой момент через меню настроек."
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_TEXT "Запустить Tail"
  !define MUI_FINISHPAGE_RUN_FUNCTION "LaunchTail"
  !insertmacro MUI_PAGE_FINISH
!macroend
