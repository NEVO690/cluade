; Close any CloudPet that is still running (including old versions that do not
; know how to hand over to a new one) so the new version really replaces it.
!macro customInit
  nsExec::Exec 'taskkill /F /T /IM "CloudPet.exe"'
  Sleep 800
!macroend
