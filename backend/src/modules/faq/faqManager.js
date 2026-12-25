const pseudoCampaigns = require('./PseudoDb');

class FAQManager {
  constructor() {
    // Shared with SemanticSearch, so edits made here are searchable too
    this.campaigns = pseudoCampaigns;
    this.nextId = 1;
    for (const campaign of this.campaigns) {
      for (const faq of campaign.faqs) {
        faq.id = this.nextId++;
      }
    }
  }

  getCampaign({ tenantId, campaignId }) {
    return this.campaigns.find(c => c.tenantId === tenantId && c.campaignId === campaignId);
  }

  // Without a campaignId, returns every FAQ of the tenant. With one, returns the
  // campaign's FAQs plus the tenant's FAQs that belong to no campaign.
  getFAQs({ tenantId, campaignId }) {
    return this.campaigns
      .filter(c => c.tenantId === tenantId)
      .filter(c => !campaignId || !c.campaignId || c.campaignId === campaignId)
      .flatMap(c => c.faqs.map(faq => this.toFAQ(c, faq)));
  }

  addFAQ({ tenantId, campaignId, question, answer }) {
    const campaign = this.getOrCreateCampaign({ tenantId, campaignId });
    const faq = { id: this.nextId++, question, answer };
    campaign.faqs.push(faq);
    return this.toFAQ(campaign, faq);
  }

  // Changes only the fields that are given. Returns null if the tenant has no such FAQ.
  updateFAQ(id, { tenantId, campaignId, question, answer }) {
    const found = this.findFAQ(id, tenantId);
    if (!found) return null;
    const { faq } = found;
    let { campaign } = found;
    if (question !== undefined) faq.question = question;
    if (answer !== undefined) faq.answer = answer;
    if (campaignId !== undefined && (campaignId || null) !== campaign.campaignId) {
      campaign.faqs.splice(campaign.faqs.indexOf(faq), 1);
      campaign = this.getOrCreateCampaign({ tenantId, campaignId });
      campaign.faqs.push(faq);
    }
    return this.toFAQ(campaign, faq);
  }

  deleteFAQ(id, { tenantId }) {
    const found = this.findFAQ(id, tenantId);
    if (!found) return false;
    const { campaign, faq } = found;
    campaign.faqs.splice(campaign.faqs.indexOf(faq), 1);
    return true;
  }

  findFAQ(id, tenantId) {
    for (const campaign of this.campaigns) {
      if (campaign.tenantId !== tenantId) continue;
      const faq = campaign.faqs.find(f => f.id === id);
      if (faq) return { campaign, faq };
    }
    return null;
  }

  // A null campaignId holds the tenant's FAQs that belong to no campaign
  getOrCreateCampaign({ tenantId, campaignId }) {
    const key = { tenantId, campaignId: campaignId || null };
    let campaign = this.getCampaign(key);
    if (!campaign) {
      campaign = { ...key, product: {}, scripts: {}, faqs: [] };
      this.campaigns.push(campaign);
    }
    return campaign;
  }

  toFAQ(campaign, faq) {
    return { ...faq, campaignId: campaign.campaignId };
  }

  getScripts({ tenantId, campaignId }) {
    const campaign = this.getCampaign({ tenantId, campaignId });
    return campaign ? campaign.scripts : {};
  }

  getProduct({ tenantId, campaignId }) {
    const campaign = this.getCampaign({ tenantId, campaignId });
    return campaign ? campaign.product : {};
  }
}

module.exports = FAQManager;
