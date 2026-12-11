# Paramètres de ../deploy.ps1 pour cette app
@{
  App        = 'price-challenge'  # nom de l'image, préfixe des projets Compose et des adresses *.localhost
  Context    = '.'                # contexte de build, depuis la racine du dépôt
  Dockerfile = 'Dockerfile'
  Backup     = $true              # la prod a un service « backup » (compose.prod.yaml)
  SyncData   = @(                 # données copiées par « deploy.ps1 sync-staging » (prod → staging)
    @{ Name = 'cache' }           # cache des lectures de circulaires par Claude (coûteux à reconstituer)
  )
}
