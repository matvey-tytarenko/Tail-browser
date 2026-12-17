# Сборка и подпись Tail для Windows x64

При отправке изменений в main и при ручном запуске [Tail Windows](https://github.com/matvey-tytarenko/Tail-browser/actions/workflows/windows.yml) собирает тестовый пакет test-unsigned. Файлы доступны пять дней. Этот режим не публикует релиз.

## Подключение SignPath

1. После одобрения проекта подключите [SignPath к GitHub Actions](https://docs.signpath.io/trusted-build-systems/github). Для проверки происхождения укажите репозиторий matvey-tytarenko/Tail-browser и workflow .github/workflows/windows.yml. Ограничьте право создавать и изменять теги v* доверенными участниками. Включите проверку происхождения и одобрение подписей согласно правилам фонда.
2. Создайте две [конфигурации](https://docs.signpath.io/artifact-configuration/syntax) в проекте SignPath. Их идентификаторы должны совпадать с указанными ниже. Используйте политику релизной подписи с меткой времени.
3. В [Actions Variables](https://github.com/matvey-tytarenko/Tail-browser/settings/variables/actions) задайте SIGNPATH_ORGANIZATION_ID, SIGNPATH_PROJECT_SLUG и SIGNPATH_POLICY_SLUG по данным SignPath.
4. В [Actions Secrets](https://github.com/matvey-tytarenko/Tail-browser/settings/secrets/actions) добавьте SIGNPATH_API_TOKEN. Используйте токен с правом запрашивать подпись только этого проекта. Не добавляйте токен в файлы репозитория.

### tail-binaries

```xml
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <zip-file>
    <pe-file path="Tail.exe"><authenticode-sign/></pe-file>
    <pe-file path="TailUpdate.exe"><authenticode-sign/></pe-file>
  </zip-file>
</artifact-configuration>
```

### tail-setup

```xml
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <zip-file>
    <pe-file path="Tail-Setup-x64.exe"><authenticode-sign/></pe-file>
  </zip-file>
</artifact-configuration>
```

## Релиз

Обновите версию в package.json и package-lock.json и дождитесь успешной сборки в main. Отправьте новый тег вида vX.Y.Z на проверенный коммит с той же версией. Не перемещайте опубликованные теги.

Сначала подписываются браузер и программа обновления. Из этих файлов собираются ZIP и установщик NSIS. Затем подписывается сам установщик. На каждый запрос отведён час. Если политика требует одобрения, подтвердите оба запроса в SignPath после проверки исходников и сборки.

После проверки подписей Windows workflow создаёт черновик GitHub Release и публикует его после загрузки файлов. Сайт получает версию через /api/latest. При сбое проверьте журнал Actions и наличие черновика перед повторным запуском.
