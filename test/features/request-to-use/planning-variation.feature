@regression
Feature: Planning variation questions in the request to use journey

  Scenario: An amendment to a planning permission that was not committed continues to who the levy is for
    Given I have created a quote for Nature Restoration Levy
    And I am on the review and amend quote details page for my quote
    And I continue
    When I accept the levy amount
    And I say the development is an amendment
    And I say the original planning permission was not committed
    Then I should be taken to "/request-to-use/defra-account-user-type"

  Scenario: Entering the NRL reference for the original planning permission when the boundaries match, and the committed reference cannot be retrieved again
    # The original certificate is for fewer housing units than the new quote, so the amendment goes on
    Given I have created a quote for Nature Restoration Levy with 5 housing units
    And I am on the review and amend quote details page for my quote
    And I have submitted my request to use the levy
    And I have created a quote for Nature Restoration Levy
    And I am on the review and amend quote details page for my quote
    And I continue
    When I accept the levy amount
    And I say the development is an amendment
    And I say the original planning permission was committed
    And I enter the NRL reference of my submitted request as the original NRL reference
    Then I should be taken to "/request-to-use/defra-account-user-type"

    # The submitted request committed the quote, so retrieving it again drops out
    When I am on the start page
    And I start a new quote
    And I select "I am ready to request to use the nature restoration levy" as what I would like to do
    And I enter the NRL reference of my submitted request
    And I enter "nrfjourneytests@gmail.com" as my email
    Then I should see that the NRL reference of my submitted request has already been used for a previous commitment

  Scenario: Entering the NRL reference for an original planning permission with a different boundary
    Given I have created a quote for Nature Restoration Levy
    And I am on the review and amend quote details page for my quote
    And I have submitted my request to use the levy
    And I have created another quote for Nature Restoration Levy with a different boundary
    And I am on the review and amend quote details page for my quote
    And I continue
    When I accept the levy amount
    And I say the development is an amendment
    And I say the original planning permission was committed
    And I enter the NRL reference of my submitted request as the original NRL reference
    Then I should be taken to "/request-to-use/original-boundary-not-matched"
    And I should see the "Details do not match" heading

  Scenario: Amending the red line boundary to match the original planning permission
    # The original certificate is for fewer housing units than the new quote, so the amendment goes on
    Given I have created a quote for Nature Restoration Levy with 5 housing units
    And I am on the review and amend quote details page for my quote
    And I have submitted my request to use the levy
    And I have created another quote for Nature Restoration Levy with a different boundary
    And I am on the review and amend quote details page for my quote
    And I continue
    When I accept the levy amount
    And I say the development is an amendment
    And I say the original planning permission was committed
    And I enter the NRL reference of my submitted request as the original NRL reference
    Then I should be taken to "/request-to-use/original-boundary-not-matched"
    And I should see the "Details do not match" heading
    When I follow the "amend your red line boundary" link
    And I click Change for "Red line boundary" on the review and amend quote details page
    And I select "Upload a file" as my boundary type
    And I continue
    And I upload "test/fixtures/original_boundary.geojson" as my boundary file
    And I save and continue on the boundary preview
    Then I should see the review and amend quote details page
    When I continue
    And I accept the levy amount
    And I say the development is an amendment
    And I say the original planning permission was committed
    And I enter the NRL reference of my submitted request as the original NRL reference
    Then I should be taken to "/request-to-use/defra-account-user-type"

  Scenario: Entering an original NRL reference that does not exist
    Given I have created a quote for Nature Restoration Levy
    And I am on the review and amend quote details page for my quote
    And I continue
    When I accept the levy amount
    And I say the development is an amendment
    And I say the original planning permission was committed
    And I enter "NRL-999999" as the original NRL reference
    Then I should be taken to "/request-to-use/original-reference-not-matched"

  Scenario: Amending a planning permission whose original commitment certificate covers the new quote's housing units
    Given I have created a quote for Nature Restoration Levy
    And I am on the review and amend quote details page for my quote
    And I have submitted my request to use the levy
    And I have created another quote for Nature Restoration Levy with 5 housing units
    And I am on the review and amend quote details page for my quote
    And I continue
    When I accept the levy amount
    And I say the development is an amendment
    And I say the original planning permission was committed
    And I enter the NRL reference of my submitted request as the original NRL reference
    Then I should be taken to "/request-to-use/use-original-commitment"
    And I should see the "You can use your original commitment certificate for this planning application" heading
