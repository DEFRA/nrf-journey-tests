@regression
Feature: Access to the commitment certificate

  Scenario: A signed-in user who did not commit to the quote is refused its commitment certificate
    Given I have created a quote for Nature Restoration Levy
    And I am on the review and amend quote details page for my quote
    And I have submitted my request to use the levy from an account that can be emailed
    And I have another Defra ID account as an individual
    And I have been sent the request to use confirmation email
    When I open the commitment certificate link in the email
    And I sign in to Defra ID with my other account and am refused the commitment certificate
    Then I should not see a commitment certificate
