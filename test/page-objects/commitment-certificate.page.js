import { Page } from './page.js'

class CommitmentCertificatePage extends Page {
  open(reference) {
    return super.open(`/request-to-use/commitment-certificate/${reference}`)
  }
}

export { CommitmentCertificatePage }
