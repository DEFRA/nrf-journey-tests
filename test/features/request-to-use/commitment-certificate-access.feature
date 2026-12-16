@regression
Feature: Access to the commitment certificate

  Scenario: A signed-in user who did not commit to the quote is refused its commitment certificate
    Given I have created a quote for Nature Restoration Levy
    And I am on the review and amend quote details page for my quote
    And I have submitted my request to use the levy
    And I have another Defra ID account as an individual
    When I open my commitment certificate
    And I sign in to Defra ID with my other account and am refused the commitment certificate
    Then I should not see a commitment certificate
