$ErrorActionPreference = 'Stop'
$taskName = 'ProjectPricingReferenceUpdate'
$projectPath = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$scriptPath = Join-Path $PSScriptRoot 'refresh-references.mjs'
$nodePath = (Get-Command node.exe -CommandType Application).Source
$action = New-ScheduledTaskAction -Execute $nodePath -Argument ('"' + $scriptPath + '"') -WorkingDirectory $projectPath
$trigger = New-ScheduledTaskTrigger -Daily -At '09:00'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive -RunLevel Limited
$existing = Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue
if ($existing) {
    if ($existing.Actions.Count -ne 1 -or $existing.Actions[0].Arguments -ne $action.Arguments) {
        throw "The task name $taskName is already in use for another installation."
    }
} else {
    Register-ScheduledTask -TaskName $taskName -TaskPath '\' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'Refresh public reference prices for the project pricing desk.' | Out-Null
}
Start-ScheduledTask -TaskName $taskName -TaskPath '\'
