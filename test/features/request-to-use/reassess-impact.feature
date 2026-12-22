@regression @admin-sign-in-off
Feature: Assess the impact again when the housing units or boundary change in request to use

  The admin quote page is the only place the levy history and the impact
  assessment show, so this runs only where the admin's sign-in is off.

  Each scenario changes one answer only, so a reassessment that ignored that
  answer would leave the totals as they were and fail the scenario.

  Scenario: Changing the housing units saves the agreed levy and assesses the impact of the saved boundary again
    Given I have created a quote for Nature Restoration Levy
    And the impact assessment of my quote has been received
    And I am on the review and amend quote details page for my quote
    When I click Change for "Number of housing units" on the review and amend quote details page
    And I enter "20" units
    Then I should see the review and amend quote details page
    And I should see "20" for "Number of housing units" on the review and amend quote details page
    When I have submitted my request to use the levy
    Then the admin quote page should show the levy history
      | journey                | units |
      | Request to use journey | 20    |
      | Quote journey          | 10    |
    And the latest levy in the admin levy history should be the amount I accepted
    And the admin quote page should show a new impact assessment

  Scenario: Changing the boundary saves the new boundary and assesses its impact again
    Given I have created a quote for Nature Restoration Levy
    And the impact assessment of my quote has been received
    And I am on the review and amend quote details page for my quote
    When I click Change for "Red line boundary" on the review and amend quote details page
    And I select "Upload a file" as my boundary type
    And I continue
    And I upload "test/fixtures/larger_boundary.geojson" as my boundary file
    And I save and continue on the boundary preview
    Then I should see the review and amend quote details page
    When I have submitted my request to use the levy
    Then the admin quote page should show
      | tab             | row           | value                            |
      | Details & dates | Boundary type | upload (larger_boundary.geojson) |
    And the admin quote page should show a new impact assessment
